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
function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 for(const file of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+file,'utf8'));
 function sql(query,...args){
  const stmt=db.prepare(query);
  return {first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})};
 }
 db.exec("INSERT INTO users VALUES('a','a','a@example.invalid',0),('b','b','b@example.invalid',0)");
 const env={SHIPSITE_ENVIRONMENT:'preview',SHIPSITE_PROJECT_ID:'local',PAYMENT_TEST_SECRET_KEY:'sk_test_'+crypto.randomUUID(),PAYMENT_TEST_WEBHOOK_SECRET:crypto.randomUUID(),STRIPE_TEST_PRICES:JSON.stringify(prices),GOOGLE_CLIENT_ID:'local',GOOGLE_CLIENT_SECRET:'local',DB:{prepare:s=>({bind:(...args)=>sql(s,...args)}),batch:stmts=>stmts.map(s=>s.run())}};
 const calls=[],state={sessions:[],subs:{}};
 t.mock.method(globalThis,'fetch',async(url,{method,headers,body})=>{
  const u=new URL(url),path=u.pathname.slice(4);
  calls.push({method,path,form:Object.fromEntries(body||[]),key:headers['Idempotency-Key'],test:headers.Authorization===`Bearer ${env.PAYMENT_TEST_SECRET_KEY}`});
  if(u.origin!=='https://api.stripe.com'||state.down)throw Error('offline');
  if(path==='checkout/sessions'&&method==='POST'){
   const order=sql('SELECT * FROM orders WHERE id=?',headers['Idempotency-Key']).first();
   const metadata=Object.fromEntries(['order_id','shipsite_tier_id','shipsite_project_id'].map(k=>[k,body.get(`metadata[${k}]`)]));
   const session={metadata,id:'cs_local'+state.sessions.length,mode:'subscription',livemode:false,status:'open',payment_status:'unpaid',amount_total:order.amount_cents,currency:'usd',total_details:{amount_discount:0},url:'https://checkout.invalid/'};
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
 function webhook(session,valid=true){
  const created=Math.floor(Date.now()/1000),body=JSON.stringify({created,id:'evt_1',type:'checkout.session.completed',livemode:false,data:{object:session}});
  const sig=createHmac('sha256',env.PAYMENT_TEST_WEBHOOK_SECRET).update(created+'.'+body).digest('hex');
  return call('webhook',null,{method:'POST',body,headers:{'stripe-signature':`t=${created},v1=${valid?sig:'0'.repeat(64)}`}});
 }
 function settle(s){
  Object.assign(s,{subscription:'sub_local',customer:'cus_local',status:'complete',payment_status:'paid'});
  state.subs.sub_local={id:s.subscription,customer:s.customer,metadata:{...s.metadata},status:'active',livemode:false,current_period_end:Math.floor(Date.now()/1000)+3600,cancel_at_period_end:false,items:{data:[{quantity:1,price:{id:prices.batch,unit_amount:800,currency:'usd',recurring:{interval:'month'}}}]}};
 }
 return {call,sql,env,calls,state,webhook,settle};
}
test('reject unknown, conflicting and missing prices',async t=>{
 const {env,call,calls}=fixture(t);
 for(const query of ['plan=other','plan=batch&period=year','plan=-year&tier=batch','tier=batch&period=week','plan=studio-year&interval=month'])assert.equal((await call('checkout?'+query)).status,400,query);
 delete env.STRIPE_TEST_PRICES;
 for(const uid of ['a',null])assert.equal((await call('checkout?plan=batch',uid)).status,503);
 assert.equal(calls.length,0);
});
test('public free-first gate remains closed',async t=>{
 const {env,calls}=fixture(t);
 const get=p=>api(new Request(origin+'/api/pay/'+p),env);
 assert.equal((await (await get('status')).json()).ready,false);
 assert.equal((await get('checkout?plan=batch')).status,503);assert.equal(calls.length,0);
});
if(plans.length){
 assert.deepEqual(plans.map(p=>[p.planId,p.interval,p.amountUsd]),[['batch','month',8],['batch-year','year',80],['studio','month',16],['studio-year','year',160]]);
 for(const {planId,interval,amountUsd} of plans)test('offline mapping '+planId,async t=>{
  const {call,calls,sql,env}=fixture(t);
  const route=`checkout?plan=${planId}&period=${interval}`;
  assert.equal((await call(route,null)).headers.get('location'),`/api/auth/google/start?tier=${planId.split('-')[0]}&period=${interval}`);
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
}
