'use client';
import {useEffect,useState} from 'react';
import {reviewText as t} from '@/lib/ui-strings';
const doneKey='shipsite-review-done';
export function ReviewInvite(){
 const [stars,setStars]=useState(0);
 const [comment,setComment]=useState('');
 const [pub,setPub]=useState(false);
 const [state,setState]=useState<'ask'|'busy'|'thanks'|'off'>('ask');
 useEffect(()=>{try{if(localStorage.getItem(doneKey))setState('off')}catch{}},[]);
 if(state==='off')return null;
 if(state==='thanks')return <p className="reviewInvite" data-shipsite-review-prompt="" role="status">{t.thanks}</p>;
 const send=async()=>{
  if(state==='busy'||!stars)return;
  setState('busy');
  try{
   const r=await fetch('/api/_site/reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rating:stars,comment:comment.trim(),public:pub,path:location.pathname})});
   if(!r.ok)throw new Error(String(r.status));
  }catch{}
  try{localStorage.setItem(doneKey,'1')}catch{}
  setState('thanks');
 };
 const skip=()=>{try{localStorage.setItem(doneKey,'1')}catch{};setState('off')};
 return <div className="reviewInvite" data-shipsite-review-prompt="">
  <p>{t.ask}</p>
  <div role="radiogroup" aria-label={t.rating}>
   {[1,2,3,4,5].map(n=><button key={n} type="button" role="radio" aria-checked={stars===n} aria-label={`${n} star${n>1?'s':''}`} onClick={()=>setStars(n)}>{stars>=n?'★':'☆'}</button>)}
  </div>
  <label>{t.comment}
   <textarea maxLength={280} rows={2} value={comment} onChange={e=>setComment(e.target.value)}/>
  </label>
  <label className="showPublic"><input type="checkbox" checked={pub} onChange={e=>setPub(e.target.checked)}/> {t.show}</label>
  <div className="actions">
   <button type="button" disabled={!stars||state==='busy'} onClick={send}>{state==='busy'?t.busy:t.send}</button>
   <button type="button" onClick={skip}>{t.skip}</button>
  </div>
 </div>;
}
