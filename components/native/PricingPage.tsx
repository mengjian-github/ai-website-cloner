import {Section,Faq,Plans,PlanCard} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {priceText as t,chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {rich} from './rich';
export default function PricingPage({content,route,config}:NativeRouteProps){
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main" className="inner pricing">
 <div className="pageTitle"><h1>{content.h1}</h1><p>{rich(content.heroText)}</p>
 </div>
 {content.sections.map(s=><Section id={s.id} key={s.id} title={s.title} lead={rich(s.body)}>
 {s.items&&<Plans periods={t}>{s.items.map((item,i)=>{
 const annual=i>0&&i%2===0,monthly=annual?s.items![i-1]:item;
 const batch=i===1||i===2;
 const tier=i===1?'batch':i===2?'batch-year':i===3?'studio':'studio-year';
 return <PlanCard key={item.title} featured={batch} name={<>{monthly.title}{batch&&<small>{t.pick}</small>}</>} billing={!i?undefined:annual?'year':'month'} price={item.body.split(' ')[0].replace(/\.$/,'')} period={i?t.per:undefined} terms={annual?item.body.slice(item.body.indexOf('billed')):undefined} features={monthly.body.slice(monthly.body.indexOf('. ')+2).split(/(?<=\.) /).filter(f=>!annual||!/^\d+ pages per month\.$/.test(f))} action={!i?<a className="ss-primary" href="/">{t.free}</a>:<a className="ss-primary" href={`/api/pay/checkout?plan=${tier}`} data-shipsite-checkout data-product={tier} data-shipsite-moment="pricing">{t.buy}</a>}/>})}</Plans>}
 {s.table&&<>
 <h3>Print workshop: one page on Free</h3>
 <p>Choose <a href="/#sample">Try a sample</a>, then <strong>Check and preview</strong>. In the asset report, look for <strong>type.css → styles.css</strong> under Mapped and <strong>poster.png</strong> under Missing. The ZIP includes the styles, not the missing poster.</p>
 <h3>How many runs for a workshop site?</h3>
 <p>Add a schedule and a booking page to the sample. Batch would check all three together and reuse the saved stylesheet mapping on the next update.</p>
 <p>For a six-page site, add three instructor profiles. Divide the page count by the plan’s batch size and round up to check the run counts below.</p>
 </>}
 {s.table&&<div className="ss-scroll"><table><thead><tr>{s.table.columns.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{s.table.rows.map(({cells},i)=><tr key={i}>{cells.map((c,j)=>j?<td key={j}>{c}</td>:<th scope="row" key={j}>{c}</th>)}</tr>)}</tbody></table></div>}
 </Section>)}
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(item=>({...item,answer:rich(item.answer)}))}/></Section>}
 </main><SiteFooter config={config}/></>
}
