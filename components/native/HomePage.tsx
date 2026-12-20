import {HeroTool,Section,Points,Faq,Closing,ToolFrame} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor,chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {Migration} from './Migration';
import {rich} from './rich';

export default function HomePage({config,content,route}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main">
 <HeroTool title={content.h1} lead={<p className="ss-hero-hint">{content.hint}</p>}>
 <Migration t={t}/>
 </HeroTool>
 <ToolFrame id="zip-flow" label="From files to ZIP" state={undefined} error={undefined}>
  <svg className="flowDiagram" viewBox="0 0 960 180" role="img" aria-label="Local HTML files are checked against the ZIP they produce, entirely in this browser." xmlns="http://www.w3.org/2000/svg">
    <defs><marker id="flowArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
    <rect className="flowBox" x="8" y="44" width="268" height="92" rx="8"/>
    <text className="flowLabel" x="142" y="82" textAnchor="middle">Your local files</text>
    <text className="flowSub" x="142" y="106" textAnchor="middle">HTML, CSS, images</text>
    <line className="flowArrow" x1="284" y1="90" x2="366" y2="90" markerEnd="url(#flowArrow)"/>
    <rect className="flowBox flowBoxWide" x="374" y="20" width="212" height="140" rx="8"/>
    <text className="flowLabel" x="480" y="80" textAnchor="middle">Local check</text>
    <text className="flowSub" x="480" y="104" textAnchor="middle">keeps what runs</text>
    <text className="flowSub" x="480" y="124" textAnchor="middle">removes what leaks</text>
    <line className="flowArrow" x1="594" y1="90" x2="676" y2="90" markerEnd="url(#flowArrow)"/>
    <rect className="flowBox" x="684" y="44" width="268" height="92" rx="8"/>
    <text className="flowLabel" x="818" y="82" textAnchor="middle">ZIP for your host</text>
    <text className="flowSub" x="818" y="106" textAnchor="middle">built in this tab</text>
    <text className="flowBadge" x="480" y="14" textAnchor="middle">nothing is uploaded</text>
  </svg>
 </ToolFrame>
 {content.sections.map((s,i)=><Section id={s.id} key={s.id} title={s.title} lead={rich(s.body)} band={i===1}>
 {(s.steps||s.items)&&<Points ordered={!!s.steps} items={(s.steps||s.items||[]).map(item=>typeof item==='string'?{text:rich(item)}:{title:item.title,text:rich(item.body)})}/>}
 {s.table && <div className="ss-scroll"><table>
 <caption>{s.table.caption}{s.table.lastCheckedAt && <> · Last updated <time dateTime={s.table.lastCheckedAt}>{s.table.lastCheckedAt}</time></>}</caption>
 <thead><tr>{s.table.columns.map(label=><th scope="col" key={label}><span style={{whiteSpace:"nowrap"}}>{label}</span></th>)}</tr></thead>
 <tbody>{s.table.rows.map(({cells})=><tr key={cells[0]}>{cells.map((cell,index)=>index===0?<th key={index} scope="row">{cell}</th>:<td key={index}>{cell}</td>)}</tr>)}</tbody>
 </table></div>}
 </Section>)}
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(item=>({...item,answer:rich(item.answer)}))}/></Section>}
 <Closing title={t.run} action={<a className="download" href="#local-files">{t.choose}</a>}/>
 </main><SiteFooter config={config}/></>
}
