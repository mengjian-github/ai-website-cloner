'use client';
import {useRef,useState,useEffect} from 'react';
import {ToolFrame,Dropzone,PrimaryAction} from '@/components/Layout';
import type {UiStrings} from '@/lib/ui-strings';
import {bundle,migrate,load,pageFile,type Entry,type Result} from './migrate';
import {ReviewInvite} from './ReviewInvite';

function Preview({html,width,title}:{html:string;width:number;title:string}){
 const ref=useRef<HTMLDivElement>(null);
 const [available,set]=useState(1024);
 useEffect(()=>{const observer=new ResizeObserver(([e])=>set(e.contentRect.width));observer.observe(ref.current!);return ()=>observer.disconnect()},[]);
 const scale=Math.min(1,available/width);
 useEffect(()=>{
  // Build an isolated browsing context before inserting the sanitized document.
  const frame=document.createElement('iframe');
  frame.setAttribute('sandbox','');frame.referrerPolicy='no-referrer';
  frame.title=title; frame.srcdoc=html;
  Object.assign(frame.style,{width:`${width}px`,height:`${Math.ceil(300/scale)}px`,transform:`scale(${scale})`,transformOrigin:'top left',marginLeft:`${Math.max(0,(available-width)/2)}px`,maxWidth:'none'});
  ref.current?.append(frame);
  return ()=>frame.remove();
 },[html,title,available,width,scale]);
 return <div ref={ref} className="viewport"/>
}
const yieldFrame=()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
export function Migration({t}:{t:UiStrings}){
 const [all,files]=useState<Entry[]>([]),[current,page]=useState(0),[width,resize]=useState(1024);
 const [result,show]=useState<(Result&{url:string})|null>(null),[error,warn]=useState(''),[stage,progress]=useState('');
 const [example,setExample]=useState(false);
 const [over,drag]=useState(false),[expanded,expand]=useState(false);
 const ticket=useRef(0),picker=useRef<HTMLInputElement>(null),folderPicker=useRef<HTMLInputElement>(null),editor=useRef<HTMLTextAreaElement>(null);
 const pages=all.filter(e=>pageFile(e.name)),selected=pages[current],ready=!!selected?.text.trim();
 useEffect(()=>()=>{if(result) URL.revokeObjectURL(result.url)},[result]);
 const [downloaded,setDownloaded]=useState(false);
 function clear(){setDownloaded(false);ticket.current++;warn('');progress('');show(null)}
 function reset(){clear();setExample(false);files([]);page(0);resize(1024);expand(false)}
 function change(entry:Entry|undefined,text:string){clear();files(entry?all.map(item=>item===entry?{...item,text}:item):[...all,{name:'index.html',text}])}
 async function read(list:File[]){
  if(!list.length)return;
  reset();const id=ticket.current;progress(t.reading);
  try{
   const incoming:Entry[]=[];
   for(const file of list){incoming.push(await load(file));if(id!==ticket.current)return}
   files(incoming);const valid=incoming.some(item=>pageFile(item.name));expand(true);
   if(!valid)warn(t.invalid);
  }catch{if(id===ticket.current)warn(t.failed)}finally{if(id===ticket.current)progress('')}
 }
 function sample(){reset();setExample(true);const list:Entry[]=[{name:'workshop.html',text:`<!doctype html><link rel="stylesheet" href="type.css"><main><h1>${t.sampleHeading}</h1><img src="poster.png"><form action="/signup"><input name="address"></form></main>`},{name:'type.css',text:'body{background:#083e38;color:#ffeb75;font-family:sans-serif}main{padding:4vw}h1{font-size:10vw;margin:0;letter-spacing:-.05em}'}];files(list);void check(list)}
 async function check(entries?:Entry[]){
  if(stage)return;
  clear();const id=ticket.current;
  const items=entries??all;
  const entry=entries?items.find(e=>pageFile(e.name)):selected;
  if(!entry?.text.trim()){warn(t.invalid);if(expanded)editor.current?.focus();else picker.current?.focus();return}
  expand(false);progress(t.checking);await yieldFrame();if(ticket.current!==id)return;
  try{
   if(/^\s*https?:\/\//i.test(entry.text)){warn(t.noUrl);expand(true);return}
   const data=migrate(items,entry);
   if(!data.hasContent){warn(t.invalid);expand(true);return}
   progress(t.packing);await yieldFrame();if(ticket.current!==id)return;
   const archive=bundle(data.files);
   show({...data,url:URL.createObjectURL(archive)});
  }catch{warn(t.failed)}finally{if(ticket.current===id)progress('')}
 }
 const state=error?'error':result?'result':stage?'working':'idle';
 return <div data-capability="local-migration" data-operation="local-migration" data-tool-id="local-migration">
 <ToolFrame id="local-files" label={t.run} state={state} error={error?'invalid_input':undefined} className="migration">
 <div className={all.length?'import loaded':'import'} onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{e.preventDefault();drag(false);void read(Array.from(e.dataTransfer.files))}}>
 <Dropzone over={over} file={<input type="file" multiple id="files" name="files" data-tool-input="files" aria-label={t.choose} ref={picker} onChange={e=>{void read(Array.from(e.target.files||[]));e.target.value=''}}/>} choose={all.length?t.change:t.choose}>
 {!all.length&&<svg aria-hidden="true" viewBox="0 0 64 52" width="64" height="52" fill="none" stroke="currentColor" strokeWidth="3"><path d="M3 47V5h21l6 7h31v35zM32 39V20m-9 9 9-9 9 9"/></svg>}
 <strong>{selected?.name||t.drop}</strong>
 </Dropzone>
 </div>
 <div className="alternatives">
 <button type="button" className="ss-secondary folder" onClick={()=>folderPicker.current?.click()}>{t.folder}</button>
 <input hidden ref={folderPicker} aria-label={t.folder} id="folder" name="folder" data-tool-input="folder" type="file" multiple {...{webkitdirectory:''}} onChange={e=>{void read(Array.from(e.target.files||[]));e.target.value=''}}/>
 {all.length?<button className="quiet" onClick={reset}>{t.reset}</button>:<button className="quiet" id="sample" data-shipsite-example onClick={sample}>{t.sample}</button>}
 <button className="quiet" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{t.options}</button></div>
 {pages.length>1&&<label>{t.entry}<select id="page" data-tool-input="page" value={current} onChange={e=>{clear();page(Number(e.target.value))}}>{pages.map((entry,i)=><option key={i} value={i}>{entry.name}</option>)}</select></label>}
 {expanded&&<div className="editors"><label>{t.source}<textarea ref={editor} id="source" name="source" data-tool-input="source" rows={3} value={selected?.text||''} spellCheck={false} onChange={e=>change(selected,e.target.value)}/></label>
 {all.filter(e=>/\.css$/i.test(e.name)).map((entry,i)=><label key={i}>{t.style}: {entry.name}<textarea rows={3} spellCheck={false} value={entry.text} onChange={e=>change(entry,e.target.value)}/></label>)}</div>}
 {error&&<p role="alert">{error}</p>}
 {!result&&<PrimaryAction aria-disabled={!ready||!!stage} onClick={()=>void check()}>{stage||(ready?t.run:t.wait)}</PrimaryAction>}
 {stage&&<div className="progress"><progress aria-label={stage} max={3} value={stage===t.reading?1:stage===t.checking?2:2.7}/><button className="quiet" onClick={clear}>{t.cancel}</button></div>}
 {!all.length&&<small>{t.privacy} <a href="/verify-no-upload/">{t.verifyLink}</a></small>}
 {result&&<div data-tool-output="checked-zip" data-state="result" className="proof">
 <div className="proofHead"><h2>{result.label}</h2><a className="download" download="checked-page.zip" onClick={()=>setDownloaded(true)} href={result.url}>{t.ready}</a>
 <div className="switches">{[1024,375].map(w=><button key={w} data-width={w} aria-pressed={width===w} onClick={()=>resize(w)}>{w===375?t.phone:t.desktop}</button>)}</div></div>
 <Preview title={t.preview} width={width} html={result.preview}/>
 <dl>{(['mapped','missing','removed'] as const).map(key=><div key={key}><dt>{t[key]}</dt><dd>{result.report[key].join(', ')||t.none}</dd></div>)}</dl>{downloaded&&<ReviewInvite/>}</div>}
 {example&&<small data-shipsite-example-credit>{t.sampleCredit}</small>}
 </ToolFrame></div>
}
