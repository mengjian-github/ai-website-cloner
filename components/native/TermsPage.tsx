import {Section,Faq} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {supportText as t,chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {rich} from './rich';
export default function TermsPage({content,route,config}:NativeRouteProps){
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main" className="inner">
 <div className="pageTitle"><h1>{content.h1}</h1><p>{rich(content.heroText)}</p></div>
 <div className="clauses"><nav aria-label={t.index}>{content.sections.map(s=><a key={s.id} href={'#'+s.id}>{s.title}</a>)}</nav><article>{content.sections.map(s=><section id={s.id} key={s.id}><h2>{s.title}</h2><p>{rich(s.body)}</p>{(s as {table?:{caption?:string;columns:string[];rows:{cells:string[]}[]}}).table&&<div className="ss-scroll"><table><caption>{(s as {table:{caption?:string}}).table.caption}</caption><thead><tr>{(s as {table:{columns:string[]}}).table.columns.map(c=><th scope="col" key={c}>{c}</th>)}</tr></thead><tbody>{(s as {table:{rows:{cells:string[]}[]}}).table.rows.map(r=><tr key={r.cells[0]}><th scope="row">{r.cells[0]}</th><td>{r.cells[1]}</td></tr>)}</tbody></table></div>}</section>)}</article></div>
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(f=>({...f,answer:rich(f.answer)}))}/></Section>}
 </main><SiteFooter config={config}/></>
}
