'use client';
import {useState} from 'react';
import {Field,Fields} from '@/components/Layout';
import {supportText as t} from '@/lib/ui-strings';
export function Support(){
 const [state,set]=useState<'busy'|'done'|'error'|'idle'>('idle');
 return <form className="supportForm" data-shipsite-contact="" onSubmit={async e=>{
 e.preventDefault();if(state==='busy')return;const form=e.currentTarget;set('busy');
 try{const r=await fetch('/api/_site/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});if(!r.ok||!(await r.json()).ok)throw Error();form.reset();set('done')}catch{set('error')}
 }}><Fields><Field htmlFor="email" label={t.email}><input id="email" autoComplete="email" type="email" required name="email" maxLength={254}/></Field><Field htmlFor="message" label={t.message}><textarea required rows={6} id="message" name="message" maxLength={5000}/></Field></Fields>
 <button className="download" type="submit" disabled={state==='busy'}>{state==='busy'?t.busy:t.send}</button>
 <p data-shipsite-status="" role="status" aria-live="polite">{t[state]}</p></form>
}
