import {Section,Faq,Cards,Closing} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {rich} from './rich';

// Frozen anchors for sections visitors jump to: offline pass, URL-based cloner contrast, supported input files.
const anchors:Record<string,string>={'network-check':'offline-proof','reading-requests':'url-contrast','bottom-line':'supported-input'};

export default function VerifyNoUploadPage({content,route,config}:NativeRouteProps){
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main" className="inner">
 <div className="pageTitle"><h1>{content.h1}</h1><p>{rich(content.heroText)}</p></div>
 {content.ctas.length>0&&<p className="ctaRow"><a className="download" href={content.ctas[0].href}>{content.ctas[0].label}</a></p>}
 {content.sections.map((s,i)=>(
  <Section key={s.id} id={s.id} title={s.title} lead={rich(s.body)} band={i===1}
   aside={s.id==='network-check'?<figure className="netPanel">
    <figcaption>Browser DevTools — Network panel</figcaption>
    <div className="netRows" role="img" aria-label="A network request log with no entries: 0 requests, 0 transferred while the tool checks and repacks the page.">
     <div className="netHead"><span>Name</span><span>Status</span><span>Type</span></div>
     <div className="netEmpty">0 requests · 0 transferred</div>
    </div>
   </figure>:undefined}>
   {anchors[s.id]&&<span id={anchors[s.id]} aria-hidden="true"/>}
   {s.items&&s.items.length>0&&<Cards>
    {s.items.map(item=><div key={item.title} className="ss-card"><h3>{item.title}</h3><p>{rich(item.body)}</p></div>)}
   </Cards>}
  </Section>
 ))}
 {!!content.faq?.length&&<Section title="FAQ and run it again with the tool" lead={rich("Read all the way through? Run the check again on the workspace itself: [open the tool](/), clear the log and process one of your own pages. And if the question left is legal — whether you also need a privacy policy local html tool visitors can rely on — that document is written and maintained separately; this experiment is evidence about behavior, not legal advice.")}><Faq items={content.faq.map(f=>({...f,answer:rich(f.answer)}))}/></Section>}
 <Closing title="Where to go next" line="Try the check on the workspace itself: open the tool, run one of your own pages and watch the network panel stay quiet." action={<>
  <a className="download" href="/">Open the workspace</a>
  <a href="/offline-html-editor/">Edit local files offline</a>
  <a href="/about/#method">How the local check works</a>
  <a href="/privacy/">Privacy policy</a>
 </>}/>
 </main><SiteFooter config={config}/></>
}
