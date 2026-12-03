import {StrictMode} from 'react';
import {act,cleanup,render,waitFor,within} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import type {Session} from '@supabase/supabase-js';
import {ProductionStudio} from './ProductionStudio';

vi.mock('../lib/supabase',()=>({supabase:{
 storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:'https://example.com/private-photo'}})})},
 auth:{getSession:async()=>({data:{session:{access_token:'test-token'}}})},
 from:(table:string)=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{display_name:'Portal Test Patient'}}),order:async()=>({data:table==='skin_cases'?[{id:'case-a',title:'Forearm record',body_area:'Forearm'}]:[]})}),
}}));
afterEach(()=>{cleanup();vi.unstubAllEnvs();vi.unstubAllGlobals();});
it('mounts clinical React views inside the authenticated shell and loads the private report',async()=>{
 vi.stubEnv('VITE_API_URL','https://api.example');
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(JSON.stringify(url.endsWith('/capabilities')?{}:{items:[{id:'scan-a',case_id:'case-a',created_at:'2026-12-03T10:00:00Z',notes:'Specific patient notes',images:[{path:'user/case-a/photo',captured_at:'2026-12-03T10:00:00Z'}],report:{summary:'Saved private observation',notice:'Clinician review required.'}}]}),{status:200,headers:{'Content-Type':'application/json'}})));
 const session={user:{id:'user',email:'test@example.com'}} as Session;
 const rendered=render(<StrictMode><ProductionStudio session={session}/></StrictMode>);
 const frame=rendered.getByTitle('DermaGuard studio') as HTMLIFrameElement;
 const doc=frame.contentDocument!;
 doc.body.innerHTML='<section id="view-scan"></section><section id="view-reports"></section>';
 await act(async()=>window.dispatchEvent(new MessageEvent('message',{source:frame.contentWindow,origin:location.origin,data:{studioReady:true}})));
 expect(within(doc.body).getByRole('heading',{name:'Dermoscopic Lesion Evaluator & Explainable AI'})).toBeInTheDocument();
 await act(async()=>window.dispatchEvent(new MessageEvent('message',{source:frame.contentWindow,origin:location.origin,data:{rpc:true,id:'load',action:'load'}})));
 await waitFor(()=>expect(within(doc.body).getByText('Portal Test Patient')).toBeInTheDocument());
 expect(within(doc.body).getByText('Specific patient notes')).toBeInTheDocument();
 expect(doc.querySelectorAll('[data-react-clinical]')).toHaveLength(2);
});
