'use client';
import {useEffect,useState} from 'react';
import {reviewText as t} from '@/lib/ui-strings';
const doneKey='shipsite-review-done';
export function ReviewInvite(){
 const [visible,setVisible]=useState(false);
 useEffect(()=>{try{setVisible(!localStorage.getItem(doneKey))}catch{setVisible(true)}},[]);
 function dismiss(){try{localStorage.setItem(doneKey,'1')}catch{} setVisible(false)}
 if(!visible)return null;
 return <div className="reviewInvite" data-shipsite-review-prompt="">
  <p>How did the checked ZIP turn out? <a href="/contact/" target="_blank" rel="noopener noreferrer" onClick={dismiss}>Share honest feedback (optional)</a></p>
  <button type="button" className="quiet" onClick={dismiss}>{t.skip}</button>
 </div>;
}
