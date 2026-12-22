'use client';
import {usePathname} from 'next/navigation';
import {Header, Footer} from '@/components/Layout';
import {AccountArea} from '@/components/AccountArea';
import type {SiteConfig} from '@/lib/site-config';
import {chromeText} from '@/lib/ui-strings';

// The header's sign-in: AccountArea renders the Sign in with Google control
// (data-shipsite-google-login) at the right end of the row and, in the phone
// menu, the account itself once signed in.
type Props={config:SiteConfig; currentPath?:string};
export function SiteHeader({config,currentPath}:Props){
 const pathname=usePathname()||currentPath;

 return <><a className="skip" href="#main">{chromeText.skip}</a><Header brand={<a className="ss-brand" href="/">{config.brandLogo&&<img alt="" src={config.brandLogo} width={36} height={36}/>}{config.brandName}</a>} links={config.nav.map(item=><a href={item.href} key={item.href} aria-current={pathname===item.href?'page':undefined}>{item.label}</a>)} actions={<AccountArea/>} menuLabel={chromeText.menu}/></>
}
// The phone menu's account list (the header row keeps the menu form), so a
// signed-in visitor sees their plan and Sign out in the drawer as well.
export function SiteMenuAccount(){
 return <AccountArea layout="list"/>;
}
export function SiteFooter({config}:Props){
 return <Footer smallprint={<>{config.footerNote} <a href="https://shipsite.ai">{chromeText.credit}</a></>}><div className="footLinks">{config.footerGroups?.map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(item=><a href={item.href} key={item.href}>{item.label}</a>)}</div>)}</div></Footer>
}
