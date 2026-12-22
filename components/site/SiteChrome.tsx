'use client';
import {usePathname} from 'next/navigation';
import {Header, Footer} from '@/components/Layout';
import {AccountArea} from '@/components/AccountArea';
import type {SiteConfig} from '@/lib/site-config';
import {chromeText} from '@/lib/ui-strings';

type Props={config:SiteConfig; currentPath?:string};
export function SiteHeader({config,currentPath}:Props){
 const pathname=usePathname()||currentPath;
 // The sign-in control at the header's right end (after the nav links, in the
 // phone menu too): AccountArea reads the account and marks data-shipsite-google-login.
 const accountLabels={signIn:chromeText.signInGoogle};
 const account=(layout:'menu'|'list')=> <AccountArea layout={layout} labels={accountLabels}/>;

 return <><a className="skip" href="#main">{chromeText.skip}</a><Header brand={<a className="ss-brand" href="/">{config.brandLogo&&<img alt="" src={config.brandLogo} width={36} height={36}/>}{config.brandName}</a>} links={config.nav.map(item=><a href={item.href} key={item.href} aria-current={pathname===item.href?'page':undefined}>{item.label}</a>)} actions={account('menu')} menuLabel={chromeText.menu} menuContent={account('list')}/></>
}
export function SiteFooter({config}:Props){
 return <Footer smallprint={<>{config.footerNote} <a href="https://shipsite.ai">{chromeText.credit}</a></>}><div className="footLinks">{config.footerGroups?.map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(item=><a href={item.href} key={item.href}>{item.label}</a>)}</div>)}</div></Footer>
}
