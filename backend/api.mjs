import { payments } from './payments.mjs';
const bytes=s=>new TextEncoder().encode(s);
export const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
export const hash=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)));
export const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const cookies=(r,k)=>r.headers.get('cookie')?.split(/; */).find(x=>x.startsWith(k+'='))?.slice(k.length+1)||'';
export function cookie(name,value,age){return `${name}=${value}; Path=/; Max-Age=${age}; SameSite=Lax; Secure${name==='shipsite_session_hint'?'':'; HttpOnly'}`}
export function go(url,...set){const h=new Headers({Location:url,'Cache-Control':'no-store'});for(const c of set)h.append('Set-Cookie',c);return new Response(null,{status:302,headers:h})}
export const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export const fail=(error,status=400)=>json({error},status);
export const now=()=>Math.floor(Date.now()/1000);
const allowed=/^(probe|retry|reason|where|moment|offer|variant|tier|plan|product|period|placement|experiment|format|tool|tool_id|operation|capability|state|error|code|source|utm_(source|medium|campaign|content)|duration_ms|seconds|count|amount_usd|currency|value|step|device|method|limit|elapsed_ms|from|to|offer_id|tier_id|experiment_id)$/;
// The two props a production visit is counted by (owner-accounts.md "Events"):
// the entrance marker only on the first external/direct landing, and the build's
// own version id. Both come from the site's kit with the values pre-validated
// there (entrance only set on the landing; site_version_id matching ver_[…]).
// They must survive the same-value filter below or the reader never sees them.
const validated=['entrance','site_version_id'];
const isEntrance=v=>v===true||v===1||v==='true';
const isVersion=v=>typeof v==='string'&&/^ver_[a-zA-Z0-9_.-]{1,124}$/.test(v);
export async function record(ctx,name,path,props={},id=random().slice(0,16),sid=''){
 const safe={};for(const [k,v] of Object.entries(props||{}))if((allowed.test(k)||validated.includes(k))&&(['number','boolean'].includes(typeof v)||typeof v==='string'&&/^[\w .:/+-]{1,90}$/.test(v)))safe[k]=v;
 // Only a real landing keeps entrance:true (a stale or forged true is dropped);
// the version id must keep its ver_ shape before it is stored.
 if(safe.entrance!==undefined&&!isEntrance(safe.entrance))delete safe.entrance;
 if(safe.site_version_id!==undefined&&!isVersion(safe.site_version_id))delete safe.site_version_id;
 if(ctx.probe)safe.probe=1;
 await ctx.sql("INSERT OR IGNORE INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)",'evt_'+id,name,/^\/[a-z0-9_/-]{0,100}$/.test(path)?path:'/',JSON.stringify(safe),new Date().toISOString(),/^[0-9a-f]{16}$/.test(sid)?sid:'').run();
}
// Trusted server events (owner-accounts.md, Events): written by the Worker's own
// server code alone, never from a browser, straight into shipsite_events with an
// evs_ id of 16 lowercase hex digits. The public events route below refuses every
// one of these names with 400 and stores nothing, so a page cannot forge them.
export const SERVER_EVENTS=['checkout_started','checkout_completed','checkout_expired','checkout_error','payment_failed','purchase','refund','paid_task'];
const serverProps=/^(plan|plan_id|offer_id|variant|moment|ref|order_id|provider|task_id|debit_id|delivery|amount_usd|test|reason|state)$/;
export async function recordServer(ctx,name,path,props={},id=random().slice(0,16)){
 if(!SERVER_EVENTS.includes(name))throw Error('event_name');
 const safe={};
 for(const [k,v] of Object.entries(props||{}))if(k!=='site_version_id'&&k!=='probe'&&serverProps.test(k)&&((typeof v==='number'&&Number.isFinite(v))||typeof v==='boolean'||(typeof v==='string'&&/^[\w .:/+-]{1,80}$/.test(v))))safe[k]=v;
 if(ctx.probe)safe.probe=1;
 const version=ctx.env?.SHIPSITE_EVENT_VERSION;if(typeof version==='string'&&isVersion(version))safe.site_version_id=version;
 await ctx.sql("INSERT OR IGNORE INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)",'evs_'+(/^[0-9a-f]{16}$/.test(id)?id:random().slice(0,16)),name,/^\/[a-z0-9_/-]{0,100}$/.test(path)?path:'/',JSON.stringify(safe),new Date().toISOString(),'').run();
}
export async function newSession(c,uid,returnTo){
 const token=random(),age=86400*30;
 await c.sql("INSERT INTO sessions VALUES(?, 'session',?,NULL,?)",await hash(token),uid,now()+age).run();
 // Mirror into shipsite_sessions (id, token_hash, user_sub, user_email, expires_at ISO)
 // so the platform auth mount keeps direct sessions valid if the broker binds later.
 await c.sql("INSERT OR IGNORE INTO shipsite_sessions VALUES(?,?,?,?,?)",uid+'-'+(await hash(token)).slice(0,16),await hash(token),uid,c.user?.email||null,new Date(now()*1000+age*1000).toISOString()).run().catch(()=>{});
 return go(returnTo,cookie('shipsite_session',token,age),cookie('shipsite_session_hint','1',age),cookie('oauth','',0));
}
function local(s,origin){try{const u=new URL(s||'/',origin);if(u.origin===origin&&/^\/(?:[a-z-]+\/)?$/.test(u.pathname))return u.href}catch{}return origin+'/'}
// GET /api/pay/plan answers a cookie-free visitor with the free plan and the public
// allowances only: buyer identity (signed_in/plan/subscription) and private grants come
// from the verified session alone. The plans catalog carries each tier's limits with its
// prices so the whole schedule is readable without a session.
const PLAN_LIMITS={
 free:{usage_per_month:20,pages_per_batch:1,batch_enabled:false,saved_asset_maps:1,combined_report:false,api_access:false},
 batch:{usage_per_month:60,pages_per_batch:5,batch_enabled:true,saved_asset_maps:3,combined_report:true,api_access:false},
 studio:{usage_per_month:240,pages_per_batch:20,batch_enabled:true,saved_asset_maps:8,combined_report:true,api_access:true},
};
const PUBLIC_PLANS=[
 {id:'free',name:'Free',tier:'free',interval:'month',amount_usd:0,limits:PLAN_LIMITS.free},
 {id:'batch',name:'Batch',tier:'batch',interval:'month',amount_usd:8,limits:PLAN_LIMITS.batch},
 {id:'batch-year',name:'Batch',tier:'batch',interval:'year',amount_usd:80,limits:PLAN_LIMITS.batch},
 {id:'studio',name:'Studio',tier:'studio',interval:'month',amount_usd:16,limits:PLAN_LIMITS.studio},
 {id:'studio-year',name:'Studio',tier:'studio',interval:'year',amount_usd:160,limits:PLAN_LIMITS.studio},
];
function planPlan(uid,subscription,session,ready,mode){
 // Buyer identity and a private grant stay behind the verified session's own row, which the request carries:
 // a cookie-free visitor sees only the public schedule and the free plan.
 const free={tier:'free',...PLAN_LIMITS.free};
 if(session&&typeof session==='object'){const tier=session.plan&&PLAN_LIMITS[session.plan]?session.plan:'free';return {ready:ready===true,mode,signed_in:session.signed_in===true,plan:tier,subscription:session.subscription===true,limits:{tier,...PLAN_LIMITS[tier]},plans:PUBLIC_PLANS};}
 if(!uid)return {ready,mode,signed_in:false,plan:'free',subscription:false,limits:free,plans:PUBLIC_PLANS};
 const tier=subscription&&subscription.valid_until>now()&&['active','trialing'].includes(subscription.status)?subscription.tier:'free';
 return {ready,mode,signed_in:true,plan:tier,subscription:Boolean(subscription&&subscription.valid_until>now()),limits:{tier,...PLAN_LIMITS[tier]},plans:PUBLIC_PLANS};
}
async function google(c){
 const {env:e,q,origin,sql,r,path}=c;
 const id=e.GOOGLE_CLIENT_ID,secret=e.GOOGLE_CLIENT_SECRET;
 // One registered callback address. On production it is the site's own domain (NEXT_PUBLIC_SITE_URL), so the apex,
 // its www twin and the workers.dev address all sign in through the same redirect URI. A start on another host is
 // sent to that address first, which keeps the nonce cookie and the callback on the same site.
 let base=origin;
 if(e.SHIPSITE_ENVIRONMENT==='production'){try{const s=new URL(e.NEXT_PUBLIC_SITE_URL);if(s.protocol==='https:'&&!s.port&&s.pathname==='/'&&s.hostname.includes('.')&&!/(?:^|\.)(?:workers\.dev|pages\.dev|localhost)$/.test(s.hostname))base=s.origin;}catch{}}
 if(base!==origin&&path.endsWith('/start')){const u=new URL(r.url),rt=q.get('returnTo')||q.get('next');if(rt&&(rt===origin||rt.startsWith(origin+'/')))u.searchParams.set('returnTo',base+rt.slice(origin.length));u.protocol='https:';u.host=new URL(base).host;return Response.redirect(u.href,308);}
 const redirect_uri=base+'/api/auth/google/callback';
 if(path.endsWith('/config'))return json({sign_in_ready:Boolean(id&&secret)});
 if(path.includes('/google/')&&(!id||!secret))return r.headers.get('accept')?.includes('text/html')||path.endsWith('/callback')?go('/?sign_in=google_auth_not_configured'):fail('google_auth_not_configured',409);
 if(path.endsWith('/start')){
 const purchase=['batch','studio'].includes(q.get('tier'))&&['month','year'].includes(q.get('period'))?'/api/pay/checkout?tier='+q.get('tier')+'&period='+q.get('period'):null;
 const state=random(),nonce=random(),verifier=random(),challenge=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(verifier))))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
 await sql("INSERT INTO sessions VALUES(?, 'oauth',NULL,?,?)",await hash(state),JSON.stringify({nonce,verifier,to:purchase||local(q.get('returnTo')||q.get('next'),base)}),now()+600).run();
 return go('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:id,redirect_uri,response_type:'code',scope:'openid email profile',state,nonce,code_challenge:challenge,code_challenge_method:'S256'}),cookie('oauth',nonce,600));
 }
 if(path.endsWith('/callback')){
 const row=await sql("DELETE FROM sessions WHERE token_hash=? AND kind='oauth' AND expires_at>? RETURNING state_json",await hash(q.get('state')||''),now()).first();
 if(!row)return fail('invalid_state');const data=JSON.parse(row.state_json);
 if(!q.get('code')||cookies(r,'oauth')!==data.nonce)return fail('invalid_state');
 const t=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({code:q.get('code'),redirect_uri,grant_type:'authorization_code',client_id:id,client_secret:secret,code_verifier:data.verifier})}).then(x=>x.json());
 if(!t.access_token||!t.id_token)return fail('oauth_failed',401);
 const claims=JSON.parse(atob(t.id_token.split('.')[1].replaceAll('-','+').replaceAll('_','/')));
 if(!['accounts.google.com','https://accounts.google.com'].includes(claims.iss)||claims.aud!==id||!(claims.exp>now())||claims.nonce!==data.nonce)return fail('oauth_failed',401);
 const u=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+t.access_token}}).then(x=>x.json());
 if(!u.sub||u.sub!==claims.sub||!u.email||u.email_verified!==true)return fail('unverified',401);
 const user=await sql('INSERT INTO users VALUES(?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email RETURNING id',random(),u.sub,u.email,now()).first();
 return newSession(c,user.id,data.to);
 }
 if(path.endsWith('/me'))return c.user?json({user:c.user,email:c.user.email,plan:c.plan}):json({user:null});
 if(path.endsWith('/logout')){
 await sql('DELETE FROM sessions WHERE token_hash=?',c.token).run();const set=[cookie('shipsite_session','',0),cookie('shipsite_session_hint','',0)];
 if(r.headers.get('accept')?.includes('text/html'))return go('/',...set);
 const res=new Response(null,{status:204});set.forEach(v=>res.headers.append('Set-Cookie',v));return res;
 }
 return fail('not_found',404)
}
async function handle(c){
 // The environment picks the keys, never the keys the Worker happens to hold.
 const live=c.env.SHIPSITE_ENVIRONMENT==='production',mode=live?'live':'test';
 const ready=(()=>{try{const key=live?c.env.PAYMENT_SECRET_KEY:c.env.PAYMENT_TEST_SECRET_KEY,products=JSON.parse((live?c.env.STRIPE_PRICES:c.env.STRIPE_TEST_PRICES)||'{}');return site.publicSalesAllowed===true&&site.runtimeRequirements.requiresBilling===true&&!site.freeFirstLaunch&&!!c.env.SHIPSITE_PROJECT_ID&&/^[sr]k_(live|test)_/.test(key||'')&&!!c.env.GOOGLE_CLIENT_ID&&!!c.env.GOOGLE_CLIENT_SECRET&&Object.keys(prices).every(id=>typeof products[id]==='string'&&/^price_\w+$/.test(products[id]));}catch{return false;}})();
 const {path,r,sql,origin}=c,post=['/api/_site/reviews','/api/_site/events','/api/_site/contact','/api/pay/webhook','/api/pay/relay','/api/auth/logout'].includes(path);
 if(path==='/api/_site/reviews'&&r.method==='GET'){
 const {results:rows}=await sql("SELECT rating,count(*) AS n FROM shipsite_reviews WHERE status='shown' GROUP BY rating").all();
 const distribution={1:0,2:0,3:0,4:0,5:0};let count=0,total=0;
 for(const {rating,n} of rows){distribution[rating]=n;count+=n;total+=rating*n}
 const {results:recent}=await sql("SELECT rating,comment,created_at AS date FROM shipsite_reviews WHERE status='shown' AND public=1 ORDER BY created_at DESC LIMIT 6").all();
 return json({count,average:count?Math.round(total/count*10)/10:null,distribution,recent});
 }
 if(r.method!==(post?'POST':'GET'))return fail('method',405);
 if(post&&!path.endsWith('/webhook')&&!path.endsWith('/relay')&&(r.headers.get('origin')!==origin&&(!path.endsWith('/events')||r.headers.has('origin'))))return fail('forbidden',403);
 if(+r.headers.get('content-length')>((path.endsWith('/webhook')||path.endsWith('/relay'))?512000:32000))return fail('too_large',413);
 const time=now();
 c.over=async (subject,cap,window=600)=>{
 const bucket=await hash([path,window,Math.floor(time/window),subject].join(':'));
 const counter=await sql('INSERT INTO rate_windows VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,time+window).first();
 return counter.hits>cap;
 };
 const cap={start:10,callback:20,logout:30,checkout:10,return:30,portal:10,contact:5,events:240}[path.split('/').pop()];
 if(typeof cap==='number'){
 const ip=r.headers.get('cf-connecting-ip');
 if(await c.over(ip,cap,path.endsWith('/events')?60:600)||path.endsWith('/contact')&&await c.over(ip,20,86400))return fail('rate_limited',429);
 if(Math.random()<.03)await c.env.DB.batch([sql('DELETE FROM rate_windows WHERE expires_at<?',time),sql('DELETE FROM sessions WHERE expires_at<?',time)]);
 }
 if(path.startsWith('/api/_site/')){
 const b=await r.json().catch(()=>null);if(!b)return fail('invalid_json');
 if(path.endsWith('/events')){
 // A deployment without its database keeps the sender healthy: the event is
// acknowledged and counted nowhere, rather than answered 503 on every page.
 if(!c.env?.DB)return json({ok:true});
 if(!/^[a-z][a-z0-9_]{1,39}$/.test(b.name||'')||SERVER_EVENTS.includes(b.name))return fail('invalid_event');
 await record(c,b.name,String(b.path||'/').split(/[?#]/)[0],b.props,undefined,typeof b.sid==='string'?b.sid:'');
 return json({ok:true});
 }
 if(path.endsWith('/contact')){
 const {email,message}=b;
 if(!r.headers.get('content-type')?.includes('application/json')||Object.keys(b).some(k=>!['email','message','path'].includes(k))||typeof email!=='string'||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||email.length>254||typeof message!=='string'||!message.trim()||message.length>5000)return fail('invalid_request');
 const page=typeof b.path==='string'&&/^\/[a-z0-9_/-]{0,99}$/.test(b.path)?b.path:'/contact/';
await sql('INSERT OR IGNORE INTO shipsite_contact_messages(id,email,message,path,payload,dedupe_hash,created_at) VALUES(?,?,?,?,?,?,?)','msg_'+random().slice(0,16),email.trim(),message.trim(),page,JSON.stringify({name:'',email:email.trim(),message:message.trim()}),await hash(JSON.stringify([email.trim(),message.trim(),Math.floor(time/600)])),new Date(time*1000).toISOString()).run();return json({ok:true});
 }
 if(path.endsWith('/reviews')){
 if(!r.headers.get('content-type')?.includes('application/json')||Object.keys(b).some(k=>!['rating','comment','public','path'].includes(k)))return fail('invalid_request');
 const rating=b.rating;
 if(!Number.isInteger(rating)||rating<1||rating>5)return fail('invalid_request');
 const comment=typeof b.comment==='string'?b.comment.trim().slice(0,280):'';
 const page=typeof b.path==='string'&&/^\/[a-z0-9_/-]{0,99}$/.test(b.path)?b.path:'/';
 const ip=r.headers.get('cf-connecting-ip');
 if(await c.over(r.headers.get('x-shipsite-qa-visit')||ip,3,86400))return fail('rate_limited',429);
 const status=comment&&/(https?:|www\.|casino|viagra|crypto)/i.test(comment)?'hidden_spam':'shown';
 await sql('INSERT INTO shipsite_reviews(id,rating,comment,public,path,version,status,created_at) VALUES(?,?,?,?,?,?,?,?)','rev_'+random().slice(0,16),rating,comment,b.public===true&&comment?1:0,page,c.env.CF_VERSION_METADATA?.id||'',status,new Date(time*1000).toISOString()).run();
 await record(c,'review_submitted',page,{rating});
 return json({ok:true});
 }
}
 const token=cookies(r,'shipsite_session');c.token=await hash(token);
 if(token)c.user=await sql("SELECT id,email FROM users JOIN sessions ON users.id=sessions.user_id WHERE sessions.token_hash=? AND kind IN ('session','buyer') AND expires_at>?",c.token,time).first();
 if(c.user)c.subscription=await sql('SELECT * FROM plans WHERE user_id=?',c.user.id).first();
 c.plan=c.subscription?.valid_until>time&&['active','trialing'].includes(c.subscription.status)?c.subscription.tier:'free';
 if(path.startsWith('/api/auth/'))return google(c);
 if(path==='/api/pay/plan'){const st=await sql('SELECT COUNT(*) AS n FROM plans').first().catch(()=>({n:0}));return json(planPlan(c.user?.id,c.subscription,null,st?.n>0,mode));}
 if(path.startsWith('/api/pay/'))return payments(c);
 return fail('not_found',404);
}
export async function api(r,env){
 const u=new URL(r.url),c={origin:u.origin,path:u.pathname,q:u.searchParams,r,env,probe:r.headers.get('x-shipsite-probe')==='1'||r.headers.has('x-shipsite-qa-visit'),sql:(s,...p)=>env.DB.prepare(s).bind(...p)};
 let res;try{res=await handle(c)}catch{res=fail('service_unavailable',503)}
 if(res.status>=400&&r.headers.get('accept')?.includes('text/html'))return go(c.path.startsWith('/api/auth/')?'/?signin=unavailable':'/pricing/?checkout=unavailable');
 return res;
}
