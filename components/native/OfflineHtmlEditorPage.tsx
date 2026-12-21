import {Faq, Points, Cards, HeroTool, Section, Closing} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {chromeText, uiStringsFor} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {Migration} from './Migration';
import {rich} from './rich';

type Template = {icon?: string; title?: string; text?: string};
type Related = {href?: string; label?: string; text?: string};
type Item = {title?: string; body?: string};
type Section0 = NativeRouteProps['content']['sections'][number];

function extra(section: Section0 | undefined): Record<string, unknown> {
  return (section as unknown as Record<string, unknown> | undefined) ?? {};
}
function str(value: unknown, fallback = ''): string { return typeof value === 'string' ? value : fallback; }
function asList<T>(value: unknown): T[] { return Array.isArray(value) ? (value as T[]) : []; }

export default function OfflineHtmlEditorPage({config,content,route}:NativeRouteProps){
 const sections = content.sections;
 const find = (id: string) => sections.find((s: Section0) => s.id === id);
 const editor = find('editor');
 const templates = find('templates');
 const stepsSection = find('how-it-works');
 const features = find('features');
 const relatedSection = find('related-pages');
 const templatesHint = str(extra(templates).hint);
 const steps = asList<string>(extra(stepsSection).steps);
 const items = asList<Item>(extra(features).items);
 const cards = asList<Template>(extra(templates).cards);
 const related = asList<Related>(extra(relatedSection).related);
 const t = uiStringsFor(config.language);
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main" className="inner">
 <HeroTool id="local-files" title={content.h1} lead={rich(content.hint)} intro={editor ? rich(editor.body) : undefined}>
  <Migration t={t}/>
 </HeroTool>
 {templates && <Section id={templates.id} title={templates.title} lead={templatesHint ? rich(templatesHint) : undefined}>
  {cards.length>0 && <Cards>
   {cards.map((card: Template, i: number)=><div key={card.title||i} className="ss-card"><h3>{card.title||''}</h3><p>{rich(str(card.text))}</p></div>)}
  </Cards>}
 </Section>}
 {stepsSection && <Section id={stepsSection.id} title={stepsSection.title} lead={str(extra(stepsSection).hint) ? rich(str(extra(stepsSection).hint)) : undefined}>
  {steps.length>0 && <Points items={steps.map((step: string, i: number)=>({key:String(i), text:rich(step)}))} ordered/>}
 </Section>}
 {features && <Section id={features.id} title={features.title}>
  {items.length>0 && <Points items={items.map((item: Item, i: number)=>({key:String(i), title:item.title, text:rich(str(item.body))}))}/>}
 </Section>}
 {relatedSection && <Section id={relatedSection.id} title={relatedSection.title}>
  {related.length>0 && <Points items={related.map((item: Related, i: number)=>({key:String(i), title:<a href={item.href||'#'}>{item.label||''}</a>, text:rich(str(item.text))}))}/>}
 </Section>}
 {!!content.faq?.length&&<Section title={chromeText.faq}><Faq items={content.faq.map((f,i)=>({key:String(i), question:f.question, answer:rich(f.answer)}))}/></Section>}
 <Closing title="Back to the editor" line="Open a file from your computer and edit it here — the preview redraws as you type, and nothing leaves the tab." action={<>
  <a className="download" href="#local-files">Open the editor</a>
  <a href="/verify-no-upload/">Verify no upload</a>
 </>}/>
 </main><SiteFooter config={config}/></>
}
