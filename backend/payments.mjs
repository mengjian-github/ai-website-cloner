import site from '../lib/site-config.json' with {type:'json'};
import {go,recordServer,fail} from './api.mjs';
// The order reference both sides of a payment share: an unpadded base64url SHA-256
// digest of the provider's opaque checkout id (owner-accounts.md, selling funnel).
const orderRef=async id=>{const d=await crypto.subtle.digest('SHA-256',enc.encode(id));return btoa(String.fromCharCode(...new Uint8Array(d))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')};
const prices={batch:800,'batch-year':8000,studio:1600,'studio-year':16000};
const enc=new TextEncoder();
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const bad=()=>json({error:'invalid_request'},400);
const offline=()=>json({error:'stripe_not_connected'},503);
const done=()=>new Response(null,{status:204});
const rdone=()=>new Response(null,{status:204,headers:{'X-Shipsite-Relay-Host':RELAY_HOST}});
// Relay handshake: the task pins this relay to the project's own production host.
const RELAY_HOST='aiwebsitecloner.net';
const stamp=()=>Math.floor(Date.now()/1000);
function plan(row){
 const active=row?.status==='active'&&row.valid_until>stamp();
 const tier=active?row.tier:'free',studio=tier==='studio',d=new Date();
 return {tier,pages_per_run:studio?20:active?5:1,period_page_limit:studio?240:active?60:null,reset_at:active?new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)).toISOString():null,saved_maps:studio?15:active?3:0,batch_enabled:active,combined_report:studio,valid_until:active?new Date(row.valid_until*1000).toISOString():null};
}
async function verify(raw,header,secret){
 const parts=header.split(','),t=parts.find(s=>s.startsWith('t='))?.slice(2);
 if(!secret||!/^\d+$/.test(t)||Math.abs(stamp()-Number(t))>300)return false;
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 for(const p of parts)if(/^v1=[a-f\d]{64}$/i.test(p)&&await crypto.subtle.verify('HMAC',key,new Uint8Array(p.slice(3).match(/../g).map(x=>parseInt(x,16))),enc.encode(t+'.'+raw)))return true;
 return false;
}
// Shared fulfillment for an ALREADY VERIFIED Stripe event: called by the site's
// own /api/pay/webhook (after STRIPE_WEBHOOK_SECRET verification) and by the
// mounted relay (lib/shipsite-relay.mjs, after OWNER_RELAY_SECRET verification).
// It carries no signature check of its own, dedupes by Stripe event id in the
// orders table across both entry paths, and returns true once every DB write
// has committed; it throws on failure so the caller can answer 503 (retry).
export async function fulfillStripeEvent(event,env){
 const live=env.SHIPSITE_ENVIRONMENT==='production',project=env.SHIPSITE_PROJECT_ID;
 const products=JSON.parse((live?env.STRIPE_PRICES:env.STRIPE_TEST_PRICES)||'{}');
 const key=live?env.PAYMENT_SECRET_KEY:env.PAYMENT_TEST_SECRET_KEY;
 const sql=(query,...args)=>{const stmt=env.DB.prepare(query).bind(...args);return {first:()=>stmt.first(),run:()=>stmt.run()};};
 async function stripe(url,form,idem){
 const response=await fetch('https://api.stripe.com/v1/'+url,{method:form?'POST':'GET',headers:{Authorization:`Bearer ${key}`,'Stripe-Version':'2024-06-20',...(idem?{'Idempotency-Key':idem}:{})},body:form?new URLSearchParams(form):undefined});
 if(!response.ok)throw Error('provider');return response.json();
 }
 function matches(session,order){
 const id=order.tier+(order.period==='year'?'-year':'');
 return !!project&&session.livemode===live&&session.mode==='subscription'&&
 session.metadata?.order_id===order.id&&session.metadata.shipsite_project_id===project&&session.metadata.shipsite_tier_id===id&&
 session.amount_total===order.amount_cents&&order.amount_cents===prices[id]&&session.currency===order.currency&&order.currency==='usd'&&session.total_details?.amount_discount===0;
 }
 async function sync(subId,eventId,created,checkout){
 if(!/^sub_\w+$/.test(subId))return false;
 const sub=await stripe('subscriptions/'+subId),m=sub.metadata;
 if(sub.id!==subId||sub.livemode!==live||m?.shipsite_project_id!==project)return false;
 const order=await sql("SELECT * FROM orders WHERE id=? AND kind='checkout'",m.order_id).first();
 if(!order||!order.user_id)return false;
 const id=order.tier+(order.period==='year'?'-year':'');
 if(!order.checkout_id||m.shipsite_tier_id!==id||!products[id]||(order.subscription_id&&order.subscription_id!==subId))return false;
 if(checkout||!order.subscription_id){
 const session=checkout||await stripe('checkout/sessions/'+order.checkout_id);
 if(session.id!==order.checkout_id||!matches(session,order)||session.subscription!==subId||!sub.customer||session.customer!==sub.customer||session.status!=='complete'||session.payment_status!=='paid')return false;
 }
 const item=sub.items.data[0];
 if(sub.items.data.length!==1||item.quantity!==1||item.price.id!==products[id]||item.price.unit_amount!==prices[id]||item.price.currency!=='usd'||item.price.recurring.interval!==order.period)return false;
 await env.DB.batch([sql(`INSERT INTO plans VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET customer_id=excluded.customer_id,subscription_id=excluded.subscription_id,tier=excluded.tier,period=excluded.period,status=excluded.status,valid_until=excluded.valid_until,cancel_at_end=excluded.cancel_at_end,last_event_at=excluded.last_event_at,last_event_id=excluded.last_event_id WHERE plans.last_event_at<=excluded.last_event_at AND (plans.subscription_id=excluded.subscription_id OR excluded.status='active')`,order.user_id,sub.customer,sub.id,order.tier,order.period,sub.status,sub.current_period_end,Number(sub.cancel_at_period_end),created,eventId),sql('UPDATE orders SET customer_id=?,subscription_id=?,status=? WHERE id=?',sub.customer,sub.id,sub.status,order.id)]);
 return order;
 }
 // Dedupe first: the same Stripe event id is granted at most once across the
 // direct webhook and the relay, keyed on the orders table's event_id column.
 if(await sql('SELECT id FROM orders WHERE event_id=?',event.id).first())return true;
 const o=event.data?.object||{};
 const refund=event.type==='charge.refunded';
 let subId=event.type.startsWith('customer.subscription.')?o.id:o.subscription;
 if(refund&&o.invoice)subId=(await stripe('invoices/'+o.invoice)).subscription;
 // Nothing this site can act on is acknowledged without side effects.
 if(!subId)return true;
 const order=await sync(subId,event.id,event.created,event.type.startsWith('checkout.session.')?o:null);
 if(!order)return true;
 const amount=refund?o.amount_refunded-(event.data.previous_attributes?.amount_refunded||0):o.amount_paid;
 if((refund||event.type==='invoice.paid')&&amount>0){
 const digest=await crypto.subtle.digest('SHA-256',enc.encode(event.id));
 const unique=Array.from(new Uint8Array(digest).slice(0,8),n=>n.toString(16).padStart(2,'0')).join('');
 // purchase and refund carry the plan, the amount and the same order reference as checkout_started.
 await recordServer({sql,env},refund?'refund':'purchase','/pricing/',{plan:order.tier+(order.period==='year'?'-year':''),amount_usd:amount/100,provider:'stripe',order_id:order.checkout_id?await orderRef(order.checkout_id):'',...(!live?{test:true}:{})},unique);
 }
 await sql("INSERT OR IGNORE INTO orders(id,user_id,kind,parent_id,event_id,status,created_at) VALUES(?,?,'event',?,?,?,?)",crypto.randomUUID(),order.user_id,order.id,event.id,event.type,stamp()).run();
 return true;
}
export async function payments(c,policy=site){
 const {env,r,path,q,sql,origin}=c;
 const uid=c.user?.id;
 const live=env.SHIPSITE_ENVIRONMENT==='production',mode=live?'live':'test',project=env.SHIPSITE_PROJECT_ID;
 const key=live?env.PAYMENT_SECRET_KEY:env.PAYMENT_TEST_SECRET_KEY;
 const keysBound=!!key&&new RegExp('^[sr]k_'+mode+'_').test(key);
 const products=JSON.parse((live?env.STRIPE_PRICES:env.STRIPE_TEST_PRICES)||'{}');
 const ready=policy.publicSalesAllowed===true&&policy.runtimeRequirements.requiresBilling===true&&!policy.freeFirstLaunch&&!!project&&keysBound&&!!env.GOOGLE_CLIENT_ID&&!!env.GOOGLE_CLIENT_SECRET&&Object.keys(prices).every(id=>typeof products[id]==='string'&&/^price_\w+$/.test(products[id]));
 if(path.endsWith('/status'))return json({keysBound,mode:keysBound?mode:'setup',project,products,ready});
 const row=uid?await sql('SELECT * FROM plans WHERE user_id=?',uid).first():null;
 if(path.endsWith('/plan'))return json(plan(row));
 async function stripe(url,form,idem){
 const response=await fetch('https://api.stripe.com/v1/'+url,{method:form?'POST':'GET',headers:{Authorization:`Bearer ${key}`,'Stripe-Version':'2024-06-20',...(idem?{'Idempotency-Key':idem}:{})},body:form?new URLSearchParams(form):undefined});
 if(!response.ok)throw Error('provider');return response.json();
 }
 function matches(session,order){
 const id=order.tier+(order.period==='year'?'-year':'');
 return !!project&&session.livemode===live&&session.mode==='subscription'&&
 session.metadata?.order_id===order.id&&session.metadata.shipsite_project_id===project&&session.metadata.shipsite_tier_id===id&&
 session.amount_total===order.amount_cents&&order.amount_cents===prices[id]&&session.currency===order.currency&&order.currency==='usd'&&session.total_details?.amount_discount===0;
 }
 async function sync(subId,eventId,created,checkout){
 if(!/^sub_\w+$/.test(subId))return false;
 const sub=await stripe('subscriptions/'+subId),m=sub.metadata;
 if(sub.id!==subId||sub.livemode!==live||m?.shipsite_project_id!==project)return false;
 const order=await sql("SELECT * FROM orders WHERE id=? AND kind='checkout'",m.order_id).first();
 if(!order||!order.user_id)return false;
 const id=order.tier+(order.period==='year'?'-year':'');
 if(!order.checkout_id||m.shipsite_tier_id!==id||!products[id]||(order.subscription_id&&order.subscription_id!==subId))return false;
 if(checkout||!order.subscription_id){
 const session=checkout||await stripe('checkout/sessions/'+order.checkout_id);
 if(session.id!==order.checkout_id||!matches(session,order)||session.subscription!==subId||!sub.customer||session.customer!==sub.customer||session.status!=='complete'||session.payment_status!=='paid')return false;
 }
 const item=sub.items.data[0];
 if(sub.items.data.length!==1||item.quantity!==1||item.price.id!==products[id]||item.price.unit_amount!==prices[id]||item.price.currency!=='usd'||item.price.recurring.interval!==order.period)return false;
 await env.DB.batch([sql(`INSERT INTO plans VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET customer_id=excluded.customer_id,subscription_id=excluded.subscription_id,tier=excluded.tier,period=excluded.period,status=excluded.status,valid_until=excluded.valid_until,cancel_at_end=excluded.cancel_at_end,last_event_at=excluded.last_event_at,last_event_id=excluded.last_event_id WHERE plans.last_event_at<=excluded.last_event_at AND (plans.subscription_id=excluded.subscription_id OR excluded.status='active')`,order.user_id,sub.customer,sub.id,order.tier,order.period,sub.status,sub.current_period_end,Number(sub.cancel_at_period_end),created,eventId),sql('UPDATE orders SET customer_id=?,subscription_id=?,status=? WHERE id=?',sub.customer,sub.id,sub.status,order.id)]);
 return order;
 }
 try{
 if(path.endsWith('/checkout')){
 const requested=q.get('plan'),tier=requested?.replace(/-year$/,'')||q.get('tier'),period=requested?(requested.endsWith('-year')?'year':'month'):q.get('period');
 const id=tier+(period==='year'?'-year':'');
 if((q.has('plan')&&requested!==id)||(q.has('period')&&q.get('period')!==period)||(q.has('tier')&&q.get('tier')!==tier)||(q.has('interval')&&q.get('interval')!==period)||['plan','tier','period','interval'].some(k=>q.getAll(k).length>1)||!['batch','studio'].includes(tier)||!['year','month'].includes(period))return bad();
 if(!ready)return offline();
 // A signed-out buyer keeps their checkout across sign-in: the same origin path is carried as the return
 // address, so once Google's redirect puts the session cookie on, the browser opens the checkout for this
 // plan. Without it the buyer lands on /pricing/ with no plan selected and has to press buy again.
 if(!uid)return go(`/api/auth/google/start?tier=${tier}&period=${period}&returnTo=${encodeURIComponent(`/api/pay/checkout?plan=${id}`)}`);
 if(plan(row).batch_enabled)return go('/api/pay/portal');
 const now=stamp();
 await sql("UPDATE orders SET status='expired' WHERE user_id=? AND status='pending' AND expires_at<=?",uid,now).run();
 const token=crypto.randomUUID();
 await sql("INSERT OR IGNORE INTO orders(id,user_id,kind,tier,period,amount_cents,currency,status,created_at,expires_at) VALUES(?,?,'checkout',?,?,?,'usd','pending',?,?)",token,uid,tier,period,prices[id],now,now+86400).run();
 const order=await sql("SELECT * FROM orders WHERE user_id=? AND status='pending' AND tier=? AND period=?",uid,tier,period).first();
 const form={mode:'subscription','line_items[0][price]':products[id],'line_items[0][quantity]':'1',success_url:origin+'/api/pay/return?session_id={CHECKOUT_SESSION_ID}',cancel_url:origin+'/pricing/',...(row?{customer:row.customer_id}:{})};
 for(const block of ['metadata','subscription_data[metadata]'])for(const [k,v] of Object.entries({order_id:order.id,shipsite_tier_id:id,shipsite_project_id:project}))form[`${block}[${k}]`]=v;
 // A lost POST response may still have created a hosted session.
 let session;
 if(order.id!==token){
 if(order.checkout_id)session=await stripe('checkout/sessions/'+order.checkout_id);
 else{
 const page=await stripe('checkout/sessions?limit=100&created[gte]='+order.created_at);
 session=page.data.find(s=>s.metadata?.order_id===order.id);
 if(!session&&page.has_more!==false)return offline();
 }
 if(session&&(!matches(session,order)||session.status!=='open'||(order.checkout_id&&session.id!==order.checkout_id)))return go('/pricing/');
 }
 if(!session)session=await stripe('checkout/sessions',form,order.id);
 if(!matches(session,order)||!session.url)return go('/pricing/');
 const result=await sql('UPDATE orders SET checkout_id=? WHERE id=? AND checkout_id IS NULL',session.id,order.id).run();
 // The provider has created the session: only now is checkout_started written, by the server path alone.
 if(result.meta.changes)await recordServer(c,'checkout_started','/pricing/',{plan_id:id,offer_id:id,order_id:await orderRef(session.id),provider:'stripe',...(!live?{test:true}:{})});
 return go(session.url);
 }
 // GET /api/pay/portal: the site's own way to manage or cancel a subscription.
// Signed-in buyer -> their plan's Stripe customer; a recognized buyer cookie ->
// that order's customer; otherwise sign in with this route as the return
// address. Short-lived portal session, no plan mutation (contract).
 // GET /api/pay/portal: the site's own place to manage or cancel a plan.
 // Signed-in buyer -> their subscription's customer; a buyer who is not signed
 // in yet goes to sign-in with this route as the return address. The IP rate
 // limit and the browser-only guard are set in backend/api.mjs (cap: portal).
 // Short-lived Stripe portal session, no plan mutation of our own (contract).
 if(path.endsWith('/portal')&&r.method==='GET'){
   let customer=row&&row.customer_id?row.customer_id:null;
   if(!customer){
     const b=(r.headers.get('cookie')||'').split(/; */).find(x=>x.startsWith('shipsite_buyer='))?.slice('shipsite_buyer='.length)||'';
     if(/^[0-9a-f-]{36}$/.test(b)){
       const o=await sql("SELECT customer_id FROM orders WHERE id=? AND kind='checkout'",b).first();
       if(o&&o.customer_id)customer=o.customer_id;
     }
   }
   if(!customer)return go('/api/auth/google/start?returnTo=%2Fapi%2Fpay%2Fportal');
  if(!keysBound)return offline();
   try{
    const session=await stripe('billing_portal/sessions',{customer,return_url:origin+'/pricing/'});
    if(session&&session.url)return go(session.url);
  }catch(e){
    // Never fail closed on an unexpected provider error: a buyer who cannot
    // open the portal must still land somewhere they can act from.
    return go('/pricing/?checkout=unavailable');
  }
  return go('/pricing/?checkout=unavailable');
 }
 if(path.endsWith('/return')){
 const id=q.get('session_id');
 if(!uid||!id||!/^cs_\w+$/.test(id)||!await sql('SELECT id FROM orders WHERE user_id=? AND checkout_id=?',uid,id).first())return go('/pricing/');
 if(!keysBound)return offline();
 const session=await stripe('checkout/sessions/'+id);
 return go(session.id===id&&await sync(session.subscription,id,stamp(),session)?'/':'/pricing/');
 }
 if(path.endsWith('/webhook')||path.endsWith('/relay')){
 const relay=path.endsWith('/relay');
 const secret=relay?env.OWNER_RELAY_SECRET:(live?env.PAYMENT_WEBHOOK_SECRET:env.PAYMENT_TEST_WEBHOOK_SECRET);
 // The relay fails closed without its secret and answers only fresh, signed payloads.
 if(relay&&!secret)return json({error:'relay_not_configured'},403);
 const text=await r.text();
 // Signature first: a wrong or missing signature is a refusal (400, or 403 on the relay), never a 503 the provider would retry.
 if(!secret||!await verify(text,r.headers.get('stripe-signature')||'',secret))return relay?json({error:'invalid_signature'},403):bad();
 // Only a genuinely signed event reaches key availability.
 if(!keysBound&&!relay)return offline();
 let event;try{event=JSON.parse(text)}catch{return relay?json({error:'invalid_signature'},403):bad()}
 const o=event.data?.object||{};
 if(relay&&event.type==='shipsite.relay.probe'){
  const proj=o.project??o.shipsite_project_id??event.project,host=o.host??event.host;
 if(proj!==project||host!==RELAY_HOST)return json({error:'relay_rejected'},403);
 // A probe is a handshake only: no records, no reads, no writes.
 return new Response(null,{status:204,headers:{'X-Shipsite-Relay-Host':RELAY_HOST}});
 }
 // Relay events must be live; the shared fulfillment re-checks project, order and amounts.
 if(relay&&event.livemode!==true)return json({error:'relay_rejected'},403);
 if(event.livemode!==live)return relay?json({error:'relay_rejected'},403):bad();
 // The event is verified: the shared fulfillment carries the grant, the refund,
 // the dedupe (by Stripe event id, shared with the mounted relay) and analytics.
 await fulfillStripeEvent(event,env);
 return relay?rdone():done();
 }
 return json({error:'not_found'},404);
 }catch{return offline()}
}
