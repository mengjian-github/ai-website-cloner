import {Section,Faq} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {supportText as t,chromeText} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {rich} from './rich';
export default function TermsPage({content,route,config}:NativeRouteProps){
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main" className="inner">
 <div className="pageTitle"><h1>{content.h1}</h1><p>{rich(content.heroText)}</p></div>
 <div className="clauses"><nav aria-label={t.index}>{content.sections.map(s=><a key={s.id} href={'#'+s.id}>{s.title}</a>)}</nav><article>{content.sections.map(s=><section id={s.id} key={s.id}><h2>{s.title}</h2><p>{rich(s.body)}</p></section>)}</article></div>
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map(f=>({...f,answer:rich(f.answer)}))}/></Section>}
 </main><SiteFooter config={config}/></>
}
