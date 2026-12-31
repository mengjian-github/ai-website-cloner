import {Section,Faq,Closing,Points} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {rich} from './rich';
import type {NativeRouteProps} from './registry';

// The live policy sections this page's worked example walks through, in the order
// they appear on /privacy/ (content/privacy.json) so each row links to its anchor there.
const policyWalk: {id:string;heading:string;what:string}[]=[
 {id:'workspace-data',heading:'Project files and settings',what:'Your own browser processes the files you supply; nothing is uploaded or retained unless you save it.'},
 {id:'account-data',heading:'Account and payment data',what:'Sign-in email and plan state for paid plans; the payment provider holds card details, not this site.'},
 {id:'support-data',heading:'Messages to the owner',what:'The reply address and message sent through the contact form, kept so the owner can respond.'},
 {id:'privacy-rights',heading:'Your privacy choices',what:'How to ask for access, correction or deletion, and the link to the cookie policy.'},
 {id:'your-files',heading:'Your Files',what:'Local processing uploads no file; only an anonymous job summary is recorded, never a file name or content.'},
];

export default function PrivacyPolicyForLocalPage({content,route,config}:NativeRouteProps){
 return <><SiteHeader config={config} currentPath={route.path}/><main id="main" className="inner">
 <div className="pageTitle"><h1>{content.h1}</h1><p>{rich(content.heroText)}</p></div>
 {content.ctas.length>0&&<p className="ctaRow"><a className="download" href={content.ctas[0].href}>{content.ctas[0].label}</a></p>}
 {content.sections.map((s,i)=>(
  <Section key={s.id} id={s.id} title={s.title} lead={rich(s.body)} band={i===1}>
   {s.id==='network-panel-check'&&<figure className="netPanel">
    <figcaption>Browser DevTools — Network panel</figcaption>
    <div className="netRows" role="img" aria-label="A network request log cleared after the page loaded: 0 requests and 0 transferred while the tool reads and repacks the test file.">
     <div className="netHead"><span>Name</span><span>Status</span><span>Type</span></div>
     <div className="netEmpty">0 requests · 0 transferred</div>
    </div>
   </figure>}
   {s.id==='device-vs-server'&&<table>
    <caption>Where each part of a migration happens</caption>
    <thead><tr><th scope="col">On your device (in the browser)</th><th scope="col">On the server</th></tr></thead>
    <tbody>
     <tr><th scope="row">Reading the HTML, CSS and images you pick</th><td>The page itself is served once, before any file is chosen.</td></tr>
     <tr><th scope="row">Repacking files into a ZIP and editing text</th><td>Sign-in and plan entitlement checks, only when you use a paid plan.</td></tr>
     <tr><th scope="row">Rendering the desktop and mobile previews</th><td>Hosted checkout at the payment provider, for paid plans only.</td></tr>
     <tr><th scope="row">Keeping the last result until you download or clear it</th><td>An anonymous job summary: job type, rough size, input format, outcome.</td></tr>
    </tbody>
   </table>}
   {s.id==='worked-example'&&<table>
    <caption>Each section of the policy on the privacy page, and what it answers</caption>
    <thead><tr><th scope="col">Policy section</th><th scope="col">What it states</th></tr></thead>
    <tbody>
     {policyWalk.map(row=><tr key={row.id}>
      <th scope="row"><a href={`/privacy/#${row.id}`}>{row.heading}</a></th>
      <td>{row.what}</td>
     </tr>)}
    </tbody>
   </table>}
   {s.items&&s.items.length>0&&<Points items={s.items.map(item=>({title:item.title,text:rich(item.body)}))}/>}
  </Section>
 ))}
 {!!content.faq?.length&&<Section title="FAQ" lead={rich("Still unsure what a policy is meant to say? The answers below cover the common questions; the check itself is on the [no-upload check page](/verify-no-upload/).")}>
  <Faq items={content.faq.map(f=>({...f,answer:rich(f.answer)}))}/>
 </Section>}
 <Closing title="Check it on your own file" line="Read the claim, then test it: open the workspace, clear the Network panel and process one of your own pages." action={<>
  <a className="download" href="/verify-no-upload/">Verify no upload</a>
  <a href="/">Open the workspace</a>
  <a href="/privacy/">Read the privacy policy</a>
  <a href="/cookies/">Cookie policy</a>
 </>}/>
 </main><SiteFooter config={config}/></>;
}
