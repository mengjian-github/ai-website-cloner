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
 return <PlanCard key={item.title} featured={batch} name={<>{monthly.title}{batch&&<small>{t.pick}</small>}</>} billing={!i?undefined:annual?'year':'month'} price={item.body.split(' ')[0].replace(/\.$/,'')} period={i?t.per:undefined} terms={annual?item.body.slice(item.body.indexOf('billed')):undefined} features={monthly.body.slice(monthly.body.indexOf('. ')+2).split(/(?<=\.) /)} action={!i?<a className="ss-primary" href="/">{t.free}</a>:<p>{t.offline}</p>}/>})}</Plans>}
 {s.table&&<div className="ss-scroll"><table><thead><tr>{s.table.columns.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{s.table.rows.map(({cells},i)=><tr key={i}>{cells.map(c=><td key={c}>{c}</td>)}</tr>)}</tbody></table></div>}
 </Section>)}
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(item=>({...item,answer:rich(item.answer)}))}/></Section>}
 </main><SiteFooter config={config}/></>
}
