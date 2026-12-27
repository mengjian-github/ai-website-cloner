import {HeroTool,Section,Points,Faq,Closing,ToolFrame} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor,chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {Migration} from './Migration';
import {rich} from './rich';

// Sections whose item lists run several screens: their items are split into
// small tables (about four rows each) so every screen has a table to land on.
const tabled=new Set(['multi-page-folder','reproducible-example','check-link-rewrites','report-left-out','rebuild-forms','zip-widths','which-job']);

function chunk<T>(list:T[],size:number){const out:T[][]=[];for(let i=0;i<list.length;i+=size)out.push(list.slice(i,i+size));return out}

// "What happens next": one compact step diagram drawn from the table's own row titles.
function NextFlow({rows}:{rows:{cells:string[]}[]}){
 return <svg className="flowDiagram" viewBox="0 0 960 110" role="img" aria-label={"What happens next: "+rows.map(r=>r.cells[0]).join(', then ')+"."} xmlns="http://www.w3.org/2000/svg">
  <defs><marker id="nextArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  {rows.slice(0,3).map((row,i)=>{
   const x=8+i*316;
   return <g key={i}>
    <rect className="flowBox" x={x} y="16" width="260" height="78" rx="8"/>
    <text className="flowSub" x={x+130} y="48" textAnchor="middle">{`Step ${i+1}`}</text>
    <text className="flowLabel" x={x+130} y="76" textAnchor="middle" fontSize="18">{row.cells[0]}</text>
    {i<2&&<line className="flowArrow" x1={x+266} y1="55" x2={x+308} y2="55" stroke="currentColor" strokeWidth="2" markerEnd="url(#nextArrow)"/>}
   </g>;
  })}
 </svg>;
}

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
 {content.sections.map((s)=>{const items=(s.items||[]) as ({title?:string;body?:string}|string)[];const chunked=tabled.has(s.id)&&items.length>0;
 return <Section id={s.id} key={s.id} title={s.title} lead={rich(s.body)}>
 {s.id==='next-step'&&s.table&&<NextFlow rows={s.table.rows}/>}
 {!chunked&&(s.steps||s.items)&&<Points ordered={!!s.steps} items={(s.steps||s.items||[]).map(item=>typeof item==='string'?{text:rich(item)}:{title:item.title,text:rich(item.body)})}/>}
 {chunked&&chunk(items,4).map((group,i)=><div className="ss-scroll" key={i}><table>
 <caption>{i>0?`${s.title} (continued)`:`${s.title} at a glance`}</caption>
 <tbody>{group.map((item,j)=>{const row=typeof item==='string'?{title:'',body:item}:item;
  return <tr key={j}>{row.title?<><th scope="row">{row.title}</th><td>{rich(row.body||'')}</td></>:<td colSpan={2}>{rich(row.body||'')}</td>}</tr>;})}</tbody>
 </table></div>)}
 {s.table && <div className="ss-scroll"><table>
 <caption>{s.table.caption}{s.table.lastCheckedAt && <> · Last updated <time dateTime={s.table.lastCheckedAt}>{s.table.lastCheckedAt}</time></>}</caption>
 <thead><tr>{s.table.columns.map(label=><th scope="col" key={label}><span style={{whiteSpace:"nowrap"}}>{label}</span></th>)}</tr></thead>
 <tbody>{s.table.rows.map(({cells})=><tr key={cells[0]}>{cells.map((cell,index)=>index===0?<th key={index} scope="row">{cell}</th>:<td key={index}>{cell}</td>)}</tr>)}</tbody>
 </table></div>}
 </Section>;})}
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(item=>({...item,answer:rich(item.answer)}))}/></Section>}
 <Closing title={t.run} action={<a className="download" href="#local-files">{t.choose}</a>}/>
 </main><SiteFooter config={config}/></>
}
