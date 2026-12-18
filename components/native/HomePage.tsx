import {HeroTool,Section,Points,Faq,Closing} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor,chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {Migration} from './Migration';
import {rich} from './rich';

export default function HomePage({config,content,route}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main">
 <HeroTool title={content.h1}><Migration t={t}/></HeroTool>
 <div className="ss-lines"><p className="introText">{rich(content.heroText)}</p></div>
 {content.sections.map((s,i)=><Section id={s.id} key={s.id} title={s.title} lead={rich(s.body)} band={i===1}>
 {(s.steps||s.items)&&<Points ordered={!!s.steps} items={(s.steps||s.items||[]).map(item=>typeof item==='string'?{text:rich(item)}:{title:item.title,text:rich(item.body)})}/>}
 </Section>)}
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(item=>({...item,answer:rich(item.answer)}))}/></Section>}
 <Closing title={t.run} action={<a className="download" href="#local-files">{t.choose}</a>}/>
 </main><SiteFooter config={config}/></>
}
