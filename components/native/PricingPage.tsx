import {Section,Faq,Plans,PlanCard} from '@/components/Layout';

// Every paid tier has its own checkout link: /api/pay/checkout?plan=<tier id>, marked
// data-shipsite-checkout with data-product="<tier id>". The monthly and the annual sets are both in
// the page's HTML; the billing pair only switches which set shows. Free never buys: its action opens
// the workspace (zero cost), it is not a checkout.
const TIER_ID:Record<string,string>={Batch:'batch',Studio:'studio'};
function PlanAction({tier,label}:{tier:string;label:string}) {
  const plan=TIER_ID[tier];
  return plan
    ? <a className="ss-plan-cta" href={`/api/pay/checkout?plan=${plan}`} data-shipsite-checkout="true" data-product={plan}>{label}</a>
    : <a className="ss-plan-cta ss-primary" href="/">{label}</a>;
}
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {priceText as t,chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {rich} from './rich';
export default function PricingPage({content,route,config}:NativeRouteProps){
 const c=content as any;
 return <>
  <SiteHeader config={config} currentPath={route}/>
  <main id="main">
   <Section h1={c.h1} lead={c.heroText} ctas={c.ctas}/>
   {c.sections?.map((s:any,i:number)=> <Section key={i} id={s.id} title={s.title} body={s.body} ctas={i?undefined:c.ctas}>
    {s.items&&<Plans periods={t}>{s.items.map((item:any,i:number)=>{
     const annual=i>0&&i%2===0,monthly=annual?s.items![i-1]:item;
     const batch=i===1||i===2;
     const tier=monthly.title.split(' ')[0];
     const ctaLabel=tier==='Batch'?'Get Batch — $8/month':tier==='Studio'?'Get Studio — $16/month':'Start free';
     return <PlanCard key={item.title} featured={batch} name={<>{monthly.title}{batch&&<small>{t.pick}</small>}</>} billing={!i?undefined:annual?'year':'month'} price={item.body.split(' ')[0].replace(/\.$/,'')} period={i?t.per:undefined} terms={annual?item.body.slice(item.body.indexOf('billed')):undefined} features={monthly.body.slice(monthly.body.indexOf('. ')+2).split(/(?<=\.) /).filter(f=>!annual||!/^\d+ pages per month\.$/.test(f))} action={!i?<PlanAction tier="Free" label={t.freeCta}/>:<PlanAction tier={tier} label={ctaLabel}/>}/>)}</Plans>}
    {s.table&&<>
     <h3>Print workshop: one page on Free</h3>
     <p>Choose <a href="/#sample">Try a sample</a>, then <strong>Check and preview</strong>. In the asset report, look for <strong>type.css → styles.css</strong> under Mapped and <strong>poster.png</strong> under Missing. The ZIP includes the styles, not the missing poster.</p>
     <h3>How many runs for a workshop site?</h3>
     <p>With six pages on Free you get six runs; on Batch two runs per month. A plan is for the months you group pages together, then you can stop it.</p>
     <Table columns={s.table.columns} rows={s.table.rows}/>
    </>}
   </Section>)}
   {c.faq&&<Faq title={chromeText.faq} items={c.faq}/>}
   {c.ctas&&<CTA heading="Start with one page" copy="Open the free workspace and check one page. Batch and Studio are there when you group pages." actions={c.ctas}/>}
  </main>
  <SiteFooter config={config}/>
 </>;
}
