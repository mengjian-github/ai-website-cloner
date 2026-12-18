import {Section,Faq} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {supportText as t,chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {rich} from './rich';
export default function AboutPage({content,route,config}:NativeRouteProps){
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main" className="inner">
 <div className="pageTitle"><h1>{content.h1}</h1><p>{rich(content.heroText)}</p></div>
 <article className="reading">{content.sections.map((s,i)=><Section key={s.id} id={s.id} title={s.title} lead={rich(s.body)} band={i===1}>{i===0&&<a className="download" href="/">{t.workspace}</a>}</Section>)}</article>
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(f=>({...f,answer:rich(f.answer)}))}/></Section>}
 </main><SiteFooter config={config}/></>
}
