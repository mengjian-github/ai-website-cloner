'use client';
import {usePathname} from 'next/navigation';
import {Header, Footer} from '@/components/Layout';
import type {SiteConfig} from '@/lib/site-config';
import {chromeText} from '@/lib/ui-strings';
import {AccountArea} from '@/components/AccountArea';
import {findRoute} from '@/lib/site-config';

type Props={config:SiteConfig; currentPath?:string};
export function SiteHeader({config,currentPath}:Props){
 const pathname=usePathname()||currentPath;

 return <><a className="skip" href="#main">{chromeText.skip}</a><Header brand={<a className="ss-brand" href="/">{config.brandLogo&&<img alt="" src={config.brandLogo} width={36} height={36}/>}{config.brandName}</a>} links={config.nav.map(item=><a href={item.href} key={item.href} aria-current={pathname===item.href?'page':undefined}>{item.label}</a>)} menuLabel={chromeText.menu} actions={<AccountArea/>}/></>
}
export function SiteFooter({config}:Props){
 const pathname=usePathname();
 const lastModified=findRoute(pathname||'/')?.lastModified;

 return <Footer smallprint={<>{config.footerNote} {lastModified&&<> · Last updated <time dateTime={lastModified}>{lastModified}</time></>} <a href="https://shipsite.ai">{chromeText.credit}</a></>}><div className="footLinks">{config.footerGroups?.map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(item=><a href={item.href} key={item.href}>{item.label}</a>)}</div>)}</div></Footer>
}
