import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {payments} from '../backend/payments.mjs';
import {api} from '../backend/api.mjs';
let contract;
try{contract=JSON.parse(readFileSync('.shipsite/plan/offline-checkout.json','utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const plans=contract?.plans||[];
if(plans.length)assert.equal(contract.offlineOnly,true);
const prices=Object.fromEntries(plans.map(({planId},i)=>[planId,`price_fixture${i}`]));
const origin='https://local.invalid';
function fixture(t,prod=false){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 for(const file of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+file,'utf8'));
 function sql(query,...args){
  const stmt=db.prepare(query);
  return {first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})};
 }
 db.exec("INSERT INTO users VALUES('a','a','a@example.invalid',0),('b','b','b@example.invalid',0)");
 const env={SHIPSITE_PROJECT_ID:'local',OWNER_RELAY_SECRET:'whsec_relay_fixture',
  ...(prod?{SHIPSITE_ENVIRONMENT:'production',PAYMENT_SECRET_KEY:'sk_live_'+crypto.randomUUID(),PAYMENT_WEBHOOK_SECRET:crypto.randomUUID(),STRIPE_PRICES:JSON.stringify(prices)}
          :{SHIPSITE_ENVIRONMENT:'preview',PAYMENT_TEST_SECRET_KEY:'sk_test_'+crypto.randomUUID(),PAYMENT_TEST_WEBHOOK_SECRET:crypto.randomUUID(),STRIPE_TEST_PRICES:JSON.stringify(prices)}),
  GOOGLE_CLIENT_ID:'local',GOOGLE_CLIENT_SECRET:'local',DB:{prepare:s=>({bind:(...args)=>sql(s,...args)}),batch:stmts=>stmts.map(s=>s.run())}};
 const calls=[],state={sessions:[],subs:{}};
 const secret=env.PAYMENT_SECRET_KEY||env.PAYMENT_TEST_SECRET_KEY;
 t.mock.method(globalThis,'fetch',async(url,{method,headers,body})=>{
  const u=new URL(url),path=u.pathname.slice(4);
  calls.push({method,path,form:Object.fromEntries(body||[]),key:headers['Idempotency-Key'],test:headers.Authorization===`Bearer ${secret}`});
  if(u.origin!=='https://api.stripe.com'||state.down)throw Error('offline');
  if(path==='checkout/sessions'&&method==='POST'){
   const order=sql('SELECT * FROM orders WHERE id=?',headers['Idempotency-Key']).first();
   const metadata=Object.fromEntries(['order_id','shipsite_tier_id','shipsite_project_id'].map(k=>[k,body.get(`metadata[${k}]`)]));
   const session={metadata,id:'cs_local'+state.sessions.length,mode:'subscription',livemode:prod,status:'open',payment_status:'unpaid',amount_total:order.amount_cents,currency:'usd',total_details:{amount_discount:0},url:'https://checkout.invalid/'};
   state.sessions.push(session);if(state.lost)throw Error('lost');return Response.json(session);
  }
  if(path==='checkout/sessions')return Response.json({data:state.sessions,has_more:false});
  const id=path.split('/').at(-1);
  return Response.json(state.subs[id]||state.sessions.find(s=>s.id===id));
 });
 function call(route,uid='a',init){
  const r=new Request(origin+'/api/pay/'+route,init),u=new URL(r.url);
  return payments({env,sql,r,origin,path:u.pathname,q:u.searchParams,user:uid?{id:uid}:null},{publicSalesAllowed:true,runtimeRequirements:{requiresBilling:true}});
 }
 function sign(body,ts,sec){const s=sec??(prod?env.PAYMENT_WEBHOOK_SECRET:env.PAYMENT_TEST_WEBHOOK_SECRET);return createHmac('sha256',s).update(ts+'.'+body).digest('hex')}
 function webhook(session,valid=true,opts={}){
  const created=Math.floor(Date.now()/1000),relay=opts.mode==='relay',livemode=relay||prod;
  const body=JSON.stringify({created,id:opts.id||'evt_'+(relay?'r1':'w1'),type:'checkout.session.completed',livemode,data:{object:session}});
  const sig=createHmac('sha256',relay?env.OWNER_RELAY_SECRET:(prod?env.PAYMENT_WEBHOOK_SECRET:env.PAYMENT_TEST_WEBHOOK_SECRET)).update(created+'.'+body).digest('hex');
  return call(relay?'relay':'webhook',null,{method:'POST',body,headers:{'stripe-signature':`t=${created},v1=${valid?sig:'0'.repeat(64)}`,'x-shipsite-relay-host':'aiwebsitecloner.net'}});
 }
 function settle(s,live=prod){
  Object.assign(s,{subscription:'sub_local',customer:'cus_local',status:'complete',payment_status:'paid',livemode:live});
  state.subs.sub_local={id:s.subscription,customer:s.customer,metadata:{...s.metadata},status:'active',livemode:live,current_period_end:Math.floor(Date.now()/1000)+3600,cancel_at_period_end:false,items:{data:[{quantity:1,price:{id:prices.batch,unit_amount:800,currency:'usd',recurring:{interval:'month'}}}]}};
 }
 return {call,sql,env,calls,state,webhook,settle,sign};
}
test('reject unknown, conflicting and missing prices',async t=>{
 const {env,call,calls}=fixture(t);
 for(const query of ['plan=other','plan=batch&period=year','plan=-year&tier=batch','tier=batch&period=week','plan=studio-year&interval=month'])assert.equal((await call('checkout?'+query)).status,400,query);
 delete env.STRIPE_TEST_PRICES;
 for(const uid of ['a',null])assert.equal((await call('checkout?plan=batch',uid)).status,503);
 assert.equal(calls.length,0);
});
test('gate stays closed where sales are disabled or first launch is held',async t=>{
 const {env,sql,calls}=fixture(t);
 const route=p=>new Request(origin+'/api/pay/'+p.split('?')[0]);
 const q=p=>new URLSearchParams(p.includes('?')?p.split('?')[1]:'');
 const hit=(p,policy)=>payments({env,sql,r:route(p),origin,path:'/api/pay/'+p.split('?')[0],q:q(p),user:{id:'a'}},policy);
 const closed={publicSalesAllowed:false,runtimeRequirements:{requiresBilling:true}};
 const paused={publicSalesAllowed:true,runtimeRequirements:{requiresBilling:true},freeFirstLaunch:true};
 assert.equal((await (await hit('status',closed)).json()).ready,false);
 assert.equal((await hit('checkout?plan=batch',closed)).status,503);
 assert.equal((await (await hit('status',paused)).json()).ready,false);
 assert.equal((await hit('checkout?plan=batch',paused)).status,503);
 assert.equal(calls.length,0);
});
if(plans.length){
 assert.deepEqual(plans.map(p=>[p.planId,p.interval,p.amountUsd]),[['batch','month',8],['batch-year','year',80],['studio','month',16],['studio-year','year',160]]);
 for(const {planId,interval,amountUsd} of plans)test('offline mapping '+planId,async t=>{
  const {call,calls,sql,env}=fixture(t);
  const route=`checkout?plan=${planId}&period=${interval}`;
  assert.equal((await call(route,null)).headers.get('location'),`/api/auth/google/start?tier=${planId.split('-')[0]}&period=${interval}&returnTo=%2Fapi%2Fpay%2Fcheckout%3Fplan%3D${planId}`);
  assert.equal(calls.length,0);
  assert.equal((await call(route)).status,302);
  const [{form,key,test}]=calls;
  assert.ok(test);assert.equal(form['line_items[0][price]'],prices[planId]);assert.equal(form['line_items[0][quantity]'],'1');
  for(const prefix of ['metadata','subscription_data[metadata]'])for(const [k,v] of Object.entries({order_id:key,shipsite_project_id:'local',shipsite_tier_id:planId}))assert.equal(form[`${prefix}[${k}]`],v);
  const row=sql('SELECT * FROM orders WHERE id=?',key).first();
  assert.deepEqual([row.period,row.amount_cents,row.currency],[interval,amountUsd*100,'usd']);
  env.STRIPE_TEST_PRICES=JSON.stringify({...prices,[planId]:''});assert.equal((await call(route)).status,503);assert.equal(calls.length,1);
 });
 const start='checkout?plan=batch';
 for(const failure of ['down','lost','duplicate'])test(failure+' lookup before retry',async t=>{
  const {call,calls,state}=fixture(t);state[failure]=true;
  assert.equal((await call(start)).status,failure==='duplicate'?302:503);state[failure]=false;
  assert.equal((await call(start)).status,302);
  assert.deepEqual(calls.map(c=>c.method),failure==='down'?['POST','GET','POST']:['POST','GET']);
  if(failure==='down')assert.equal(calls[2].key,calls[0].key);
 });
 test('signature, foreign order, delayed settlement and replay',async t=>{
  const {call,sql,state,webhook,settle}=fixture(t);await call(start);const [s]=state.sessions;settle(s);
  const free=()=>assert.equal(sql('SELECT count(*) n FROM plans').first().n,0);
  assert.equal((await webhook(s,false)).status,400);free();
  await webhook({...s,id:'cs_foreign'});free();
  s.payment_status='unpaid';await webhook(s);free();
  s.payment_status='paid';assert.equal((await webhook(s)).status,204);assert.equal((await webhook(s)).status,204);
  assert.equal((await (await call('plan')).json()).tier,'batch');assert.equal(sql('SELECT count(*) n FROM orders WHERE event_id IS NOT NULL').first().n,1);
 });
 test('return belongs to buyer, project, amount and original subscription',async t=>{
  const {call,sql,state,settle}=fixture(t);await call(start);await call(start,'b');const [s,other]=state.sessions;settle(s);
  const route='return?session_id='+s.id;
  await call(route,'b');assert.equal(sql('SELECT * FROM plans').first(),undefined);
  const sub=state.subs.sub_local;sub.metadata.order_id=other.metadata.order_id;
  await call(route);assert.equal(sql('SELECT * FROM plans').first(),undefined);sub.metadata.order_id=s.metadata.order_id;
  for(const patch of [{amount_total:1},{currency:'eur'},{livemode:true},{metadata:{...s.metadata,shipsite_project_id:'foreign'}},{total_details:{amount_discount:10}}]){
   const before={...s};Object.assign(s,patch);await call(route);assert.equal(sql('SELECT * FROM plans').first(),undefined);Object.assign(s,before);
  }
  assert.equal((await call(route)).headers.get('location'),'/');assert.equal(sql('SELECT user_id FROM plans').first().user_id,'a');
 });
 test('relay probe: 204, header, mismatches 403, stale signature, fail closed, no mutation',async t=>{
  const {call,sql,env}=fixture(t);
  const counts=()=>[sql('SELECT count(*) n FROM plans').first().n,sql('SELECT count(*) n FROM orders').first().n,sql('SELECT count(*) n FROM orders WHERE event_id IS NOT NULL').first().n];
  const before=counts();
  const body=(o)=>JSON.stringify({id:'evt_probe',type:'shipsite.relay.probe',data:{object:o}});
  const post=(b,opts={})=>{
   const ts=opts.ts??Math.floor(Date.now()/1000);
   const key=opts.secret??env.OWNER_RELAY_SECRET??'';
   const sig=createHmac('sha256',key).update(ts+'.'+b).digest('hex');
   return call('relay',null,{method:'POST',body:b,headers:{'stripe-signature':`t=${ts},v1=${sig}`,'x-shipsite-relay-host':opts.host??'aiwebsitecloner.net'}});
  };
  const ok=await post(body({project:'local',host:'aiwebsitecloner.net'}));
  assert.equal(ok.status,204);assert.equal(ok.headers.get('x-shipsite-relay-host'),'aiwebsitecloner.net');
  assert.deepEqual(counts(),before);
  assert.equal((await post(body({project:'foreign',host:'aiwebsitecloner.net'}))).status,403);
  assert.equal((await post(body({project:'local',host:'other.example'}))).status,403);
  assert.deepEqual(counts(),before);
  const stale=body({project:'local',host:'aiwebsitecloner.net'});
  assert.equal((await post(stale,{ts:Math.floor(Date.now()/1000)-400})).status,403);
  assert.equal((await post(stale,{secret:'wrong_secret'})).status,403);
  assert.equal((await post(stale,{ts:Math.floor(Date.now()/1000),secret:'wrong_secret'})).status,403);
  delete env.OWNER_RELAY_SECRET;
  assert.equal((await post(stale)).status,403);
  env.OWNER_RELAY_SECRET='whsec_relay_fixture';
  assert.deepEqual(counts(),before);
 });
 test('relay fulfillment once, live mode required, probe never mutates, replay shared with webhook',async t=>{
  const {call,sql,state,settle,webhook}=fixture(t,true);
  assert.equal((await call(start)).status,302);
  const [s]=state.sessions;settle(s,true);
  const beforeOrders=sql('SELECT count(*) n FROM orders').first().n;
  // test-mode relay event must never grant
  const probe=JSON.stringify({id:'evt_probe2',type:'shipsite.relay.probe',data:{object:{project:'local',host:'aiwebsitecloner.net'}}});
  const ts=Math.floor(Date.now()/1000);
  const sig=t=>createHmac('sha256','whsec_relay_fixture').update(t+'.'+probe).digest('hex');
  const r1=await call('relay',null,{method:'POST',body:probe,headers:{'stripe-signature':`t=${ts},v1=${sig(ts)}`,'x-shipsite-relay-host':'aiwebsitecloner.net'}});
  assert.equal(r1.status,204);assert.equal(sql('SELECT count(*) n FROM plans').first().n,0);
  assert.equal(sql('SELECT count(*) n FROM orders').first().n,beforeOrders);
  // live-mode relay checkout.session.completed grants
  const r2=await webhook(s,true,{mode:'relay',id:'evt_relay_live'});
  assert.equal(r2.status,204);assert.equal(r2.headers.get('x-shipsite-relay-host'),'aiwebsitecloner.net');
  assert.equal((await (await call('plan')).json()).tier,'batch');
  assert.equal(sql('SELECT count(*) n FROM orders WHERE event_id=?','evt_relay_live').first().n,1);
  const eventRows=sql('SELECT count(*) n FROM orders WHERE event_id IS NOT NULL').first().n;
  // replay via relay, then via direct webhook: still one fulfillment
  const r3=await webhook(s,true,{mode:'relay',id:'evt_relay_live'});
  assert.equal(r3.status,204);
  const r4=await webhook(s,true,{mode:'direct',id:'evt_relay_live'});
  assert.equal(r4.status,204);
  assert.equal(sql('SELECT count(*) n FROM plans').first().n,1);
  assert.equal(sql('SELECT count(*) n FROM orders WHERE event_id IS NOT NULL').first().n,eventRows);
  // livemode:false relay event for a real type is refused
  const mismatch=JSON.stringify({id:'evt_bad_mode',type:'checkout.session.completed',livemode:false,data:{object:s}});
  const t2=Math.floor(Date.now()/1000),s2=createHmac('sha256','whsec_relay_fixture').update(t2+'.'+mismatch).digest('hex');
  const r5=await call('relay',null,{method:'POST',body:mismatch,headers:{'stripe-signature':`t=${t2},v1=${s2}`,'x-shipsite-relay-host':'aiwebsitecloner.net'}});
  assert.equal(r5.status,403);
  assert.equal(sql('SELECT count(*) n FROM orders WHERE event_id=?','evt_bad_mode').first().n,0);
 });
}
