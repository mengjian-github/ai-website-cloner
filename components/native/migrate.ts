import { parse, type DefaultTreeAdapterMap } from 'parse5';
import * as css from 'css-tree';
import { zipSync, unzipSync, strToU8 } from 'fflate';

export type Entry = {name:string; text:string; bytes?:Uint8Array; image?:string};
export type Report = {mapped:string[]; missing:string[]; removed:string[]};
type Node = DefaultTreeAdapterMap['node'];
const htmlTags = new Set('address article aside footer header h1 h2 h3 h4 h5 h6 hgroup main nav search section blockquote div p ol ul menu li dl dt dd figure figcaption hr pre a abbr b bdi bdo br cite code data dfn em i kbd mark q rp rt ruby s samp small span strong sub sup time u var wbr del ins img picture table caption colgroup col tbody tfoot thead tr td th details summary'.split(' '));
const attrs = new Set('alt width height id class title lang dir colspan rowspan scope start reversed datetime open role aria-label aria-hidden aria-labelledby aria-describedby'.split(' '));
const escape = (s:string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const leaf = (s:string) => s.split('/').pop()!;
export const pageFile = (s:string) => /\.html?$/i.test(s);
const picture = /\.(?:jpe?g|gif|png|webp|avif)$/i;
export async function load(file:File, name=file.webkitRelativePath || file.name):Promise<Entry>{
 if (!picture.test(name)) return {name,text:pageFile(name)||/\.css$/i.test(name)?await file.text():''};
 const bytes = new Uint8Array(await file.arrayBuffer());
 const tag = String.fromCharCode(...bytes.subarray(0,16));
 const ok = /\.png$/i.test(name)?tag.startsWith('\x89PNG\r\n\x1a\n'):/\.jpe?g$/i.test(name)?tag.startsWith('\xff\xd8\xff'):/\.gif$/i.test(name)?/^GIF8[79]a/.test(tag):/\.webp$/i.test(name)?/^RIFF[\s\S]{4}WEBP/.test(tag):/^[\s\S]{4}ftypavi[fs]/.test(tag);
 if(!ok) return {name,text:''};
 const image=await new Promise<string>((resolve,reject)=>{const r=new FileReader(); r.onload=()=>resolve(String(r.result));r.onerror=reject;r.readAsDataURL(new Blob([bytes],{type:'image/'+leaf(name).split('.').pop()!.toLowerCase().replace(/^jpg$/,'jpeg')}))});
 return {name,text:'',bytes,image};
}
function match(entries:Entry[],base:string,url:string){
 let path:string;
 try{path=decodeURIComponent(url.split(/[?#]/)[0]).replaceAll('\\','/')}catch{return}
 const parts = path.startsWith('/')?[]:base.split('/').slice(0,-1);
 for(const p of path.split('/')) if(p==='..')parts.pop();else if(p && p!=='.')parts.push(p);
 const key=parts.join('/');
 const direct=entries.find(e=>e.name===key); if(direct)return direct;
 const suffix=entries.filter(e=>e.name.endsWith('/'+key)); if(suffix.length===1)return suffix[0];
 const candidates=entries.filter(e=>leaf(e.name)===leaf(key)); return candidates.length===1?candidates[0]:undefined;
}
export const policy="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
export function migrate(all:Entry[],page:Entry){
 const report:Report={mapped:[],missing:[],removed:[]};
 const used=new Map<Entry,string>();
 const styles:string[]=[];
 let title='',heading='',content='';
 const log=(key:keyof Report,item:string)=>{report[key].push(item.slice(0,360));return ''};
 function resolve(base:string,url:string,style=false){
  if(!url.trim()||/^[a-z][a-z\d+.-]*:|^[/\\]{2}|[\0-\x1f]/i.test(url.trim()))return log('removed',url||base);
  const entry=match(all,base,url.trim());
  if(!entry)return log('missing',url);
  if(style){
   if(!/\.css$/i.test(entry.name))return log('removed',url);
   log('mapped',entry.name+' → styles.css');return cleanCSS(entry.text,entry.name);
  }
  if(!entry.bytes)return log('removed',entry.name);
  if(!used.has(entry))used.set(entry,`images/${used.size+1}-${leaf(entry.name).replace(/[^a-zA-Z0-9._-]/g,'_').slice(-80).toLowerCase()}`);
  const target=used.get(entry)!;log('mapped',entry.name+' → '+target);return target;
 }
 function cleanCSS(value:string,base:string,inline=false){
  try{
   const ast=css.parse(value,{context:inline?'declarationList':'stylesheet'});
   css.walk(ast,function(n,item,list){
    if(n.type==='Atrule' && !/^(media|supports|layer|container)$/i.test(n.name)){
     log('removed','@'+n.name+' ('+base+')');list.remove(item);return css.walk.skip;
    }
    if(n.type==='Declaration'){
     let unsafe=/^(behavior|-moz-binding)$/i.test(n.property)||/[\\<>]/.test(css.generate(n));
     css.walk(n,m=>{
      if(m.type==='Url'){const ref=resolve(base,m.value);if(ref)m.value=ref;else unsafe=true}
      if(m.type==='Raw'||(m.type==='Function'&&/(url|image|expression|src|paint|element)/i.test(m.name)))unsafe=true;
     });
     if(unsafe){list.remove(item);log('removed',base+': '+n.property)}return css.walk.skip;
    }
    if(n.type==='Raw')throw Error();
   });
   const output=css.generate(ast);if(/<\/style|\\|@import/i.test(output))throw Error();return output;
  }catch{return log('removed',base+' (CSS)')}
 }
 function text(n:Node):string{return 'value' in n?n.value:'childNodes' in n?n.childNodes.map(text).join(''):''}
 function render(n:Node,depth=0):string{
  if(depth>150)return log('removed','…');
  if('value' in n){content+=' '+n.value;return escape(n.value)}
  const children=()=> 'childNodes' in n?n.childNodes.map(c=>render(c,depth+1)).join(''):'';
  if(!('tagName' in n))return children();
  const t=n.tagName,a=Object.fromEntries(n.attrs.map(a=>[a.name,a.value]));
  if(t==='title'){title=text(n);return ''}
  if(['html','head','body'].includes(t))return children();
  if(t==='meta'&&(a.charset||a.name)&&!a['http-equiv'])return '';
  if(t==='style'){styles.push(cleanCSS(text(n),page.name));return ''}
  if(t==='link'&&a.rel?.toLowerCase()==='stylesheet'&&a.href){styles.push(resolve(page.name,a.href,true));return ''}
  if(!htmlTags.has(t)){
   log('removed','<'+t+'>'+ (a.src||a.href?' '+(a.src||a.href):''));
   return /^(form|fieldset|label|button|center|font|section|[a-z]+-[a-z-]+)$/.test(t)?children():'';
  }
  if(t==='h1'&&!heading)heading=text(n);
  let at='';
  for(const [key,raw] of Object.entries(a)){
   let val=raw;
   if(key==='style')val=cleanCSS(raw,page.name,true);
   else if(key==='src'&&t==='img')val=resolve(page.name,raw);
   else if(key==='href'&&t==='a'&&/^#[\w-]+$/.test(raw))val=raw;
   else if(!attrs.has(key)) {log('removed',t+' '+key+(key==='href'?' '+raw:''));continue}
   if(val||['alt','open','reversed'].includes(key))at+=` ${key}="${escape(val)}"`;
  }
  if(t==='img'&&!at.includes(' src="'))return escape(a.alt||'');
  return `<${t}${at}>`+(/^(img|br|hr|wbr|col)$/.test(t)?'':children()+`</${t}>`);
 }
 const body=render(parse(page.text));
 for(const e of all)if(!pageFile(e.name)&&!e.bytes&&!/\.css$/i.test(e.name))log('removed',e.name);
 for(const k of Object.keys(report) as (keyof Report)[])report[k]=Array.from(new Set(report[k]));
 const label=(heading||title||content).replace(/\s+/g,' ').trim().slice(0,100)||page.name;
 const common=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title||label)}</title>`;
 const sheet='img{max-width:100%}\n'+styles.join('\n');
 const html=common+`<link rel="stylesheet" href="styles.css"></head><body>${body}</body></html>`;
 const files:Record<string,Uint8Array>={'index.html':strToU8(html),'styles.css':strToU8(sheet)};
 const data=new Map<string,string>();
 for(const [entry,target] of used){files[target]=entry.bytes!;data.set(target,entry.image!)}
 const preview=common+`<meta http-equiv="Content-Security-Policy" content="${policy}"><style>${sheet}</style></head><body>${body}</body></html>`;
 return {preview:preview.replace(/images\/\d+-[\w.-]+/g,key=>data.get(key)||key),label,files,report,hasContent:!!content.trim()||used.size>0||/<(?:table|hr|div|section)[ >]/.test(body)};
}
export type Result=ReturnType<typeof migrate>;
export function bundle(files:Result['files']){
 const zipped=zipSync(files,{level:0});const read=unzipSync(zipped);
 for(const [name,bytes] of Object.entries(files)){
  if(read[name]?.length!==bytes.length||!bytes.every((b,i)=>read[name][i]===b))throw Error();
 }
 return new Blob([new Uint8Array(zipped)],{type:'application/zip'});
}
