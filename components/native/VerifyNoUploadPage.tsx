import {Section,Faq,Cards,Closing} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {rich} from './rich';

export default function VerifyNoUploadPage({content,route,config}:NativeRouteProps){
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main" className="inner">
 <div className="pageTitle"><h1>{content.h1}</h1><p>{rich(content.heroText)}</p></div>
 {content.ctas.length>0&&<p className="ctaRow"><a className="download" href={content.ctas[0].href}>{content.ctas[0].label}</a></p>}
 {content.sections.map((s,i)=>(
  <Section key={s.id} id={s.id} title={s.title} lead={rich(s.body)} band={i===1}>
   {s.items&&s.items.length>0&&<Cards>
    {s.items.map(item=><div key={item.title} className="ss-card"><h3>{item.title}</h3><p>{rich(item.body)}</p></div>)}
   </Cards>}
  </Section>
 ))}
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(f=>({...f,answer:rich(f.answer)}))}/></Section>}
 <Closing title="Where to go next" line="Try the check on the workspace itself: open the tool, run one of your own pages and watch the network panel stay quiet." action={<>
  <a className="download" href="/">Open the workspace</a>
  <a href="/migration/">How the local check works</a>
  <a href="/privacy/">Privacy policy</a>
 </>}/>
 </main><SiteFooter config={config}/></>
}
