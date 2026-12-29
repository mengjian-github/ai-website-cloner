import {Section,Faq,Cards,Closing} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {chromeText, uiStringsFor} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {Migration} from './Migration';
import {rich} from './rich';

export default function OfflineHtmlEditorPage({content,route,config}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main" className="inner">
 <div className="pageTitle"><h1>{content.h1}</h1></div>
 <div id="workspace"><Migration t={t}/></div>
 {/* The lede sits under the tool: the first screen is the H1 and the workspace itself. */}
 <p className="pageLead">{rich(content.heroText)}</p>
 <Section title={content.sections[0].title} lead={rich(content.sections[0].body)}>
  {content.sections[0].items&&content.sections[0].items.length>0&&<Cards>
   {content.sections[0].items.map(item=><div key={item.title} className="ss-card"><h3>{item.title}</h3><p>{rich(item.body)}</p></div>)}
  </Cards>}
 </Section>
 {content.sections.slice(1).map((s,i)=>(
  <Section key={s.id} id={s.id} title={s.title} lead={rich(s.body)} band={i===1}>
   {s.items&&s.items.length>0&&<Cards>
    {s.items.map(item=><div key={item.title} className="ss-card"><h3>{item.title}</h3><p>{rich(item.body)}</p></div>)}
   </Cards>}
  </Section>
 ))}
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(f=>({...f,answer:rich(f.answer)}))}/></Section>}
 <Closing title="Where to go next" line="Prefer to watch the network panel while a page runs? The self-verification guide walks the same workspace with the browser's own checks." action={<>
  <a className="download" href="#workspace">Choose local files</a>
  <a href="/verify-no-upload/">Verify nothing is uploaded</a>
  <a href="/">Main workspace</a>
 </>}/>
 </main><SiteFooter config={config}/></>
}
