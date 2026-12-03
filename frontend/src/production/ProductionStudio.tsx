function makeId(){if(crypto.randomUUID)return crypto.randomUUID();const a=crypto.getRandomValues(new Uint8Array(16));a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const s=Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');return s.slice(0,8)+'-'+s.slice(8,12)+'-'+s.slice(12,16)+'-'+s.slice(16,20)+'-'+s.slice(20);}
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import markup from '../reference/prototype.html?raw';
import bridge from './studio.js?raw';
import studioCss from '../styles.css?inline';
import { ApiRequestError, saveScanPhotos } from './saveScanPhotos';
import { ScanStudioView } from '../clinical/ScanStudioView';
import { HealthReportView } from '../clinical/HealthReportView';
import type { AnalysisInput, ClinicalContext, ScanRecord } from '../clinical/types';
import clinicalCss from '../clinical/clinical.css?inline';

export function ProductionStudio({session}:{session:Session}) {
 const frame=useRef<HTMLIFrameElement>(null);
 const [context,setContext]=useState<ClinicalContext>({profile:{},scans:[],cases:[]});
 const [hosts,setHosts]=useState<{scan:HTMLElement;reports:HTMLElement}|null>(null);
 const [selectedId,setSelectedId]=useState('');
 const analyzeRef=useRef<(input:AnalysisInput,progress:(label:string)=>void)=>Promise<ScanRecord>>(async()=>{throw Error('Records are still loading.');});
 const navigate=(view:string)=>frame.current?.contentWindow?.postMessage({studioNavigate:view==='home'?'dashboard':view},location.origin);
 const html=useMemo(()=>markup.replace('</head>',`<style>${studioCss}</style><style>main {padding:0!important;} main > div {max-height:none!important;border-radius:0!important;} .tab-view.hidden{display:none!important;}#view-scan:has([data-react-clinical]),#view-reports:has([data-react-clinical]){padding:0!important;max-width:none!important;}#view-scan:has([data-react-clinical])>:not([data-react-clinical]),#view-reports:has([data-react-clinical])>:not([data-react-clinical]){display:none!important;}</style></head>`).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',`<script>${bridge.replace("__DERMAGUARD_APP_ORIGIN__",JSON.stringify(window.location.origin))}</script></body>`),[]);
 useEffect(()=>{
  const bucket=supabase.storage.from('dermaguard-photos');
  let latest:any;
  const signed=new Map<string,{url:string;expires:number}>();
  async function api(path:string,body?:unknown,binary=false,method=body?'POST':'GET'){
   const {data,error}=await supabase.auth.getSession();if(error||!data.session)throw new Error('Please sign in again.');
   const base=import.meta.env.VITE_API_URL;if(!base)throw new Error('Backend URL is not configured.');
   const origin=import.meta.env.DEV&&path==='/scans/analyze'?location.origin:base.replace(/\/$/,'');
   const response=await fetch(origin+'/api/v1'+path,{method,headers:{Authorization:'Bearer '+data.session.access_token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
   if(!response.ok){const detail=await response.json().catch(()=>({}));throw new ApiRequestError(response.status,typeof detail.detail==='string'?detail.detail:'Request failed.');}
   if(response.status===204)return;
   return binary?response.blob():response.json();
  }
  async function sign(path:string){const cached=signed.get(path);if(cached&&cached.expires>Date.now())return cached.url;const {data,error}=await bucket.createSignedUrl(path,1800);if(error)throw error;signed.set(path,{url:data.signedUrl,expires:Date.now()+1500000});return data.signedUrl;}
  async function load(){
   const [{data:profile,error:p},{data:cases,error:c},records,capabilities]=await Promise.all([supabase.from('patient_profiles').select('*').eq('user_id',session.user.id).maybeSingle(),supabase.from('skin_cases').select('*').order('created_at',{ascending:false}),api('/scans'),api('/capabilities')]);
   if(p||c)throw p||c;
   const scans=await Promise.all(records.items.map(async(row:any)=>({...row,images:await Promise.all(row.images.map(async(image:any)=>({...image,url:await sign(image.path)})))})));
   latest={profile:{...profile,user_id:session.user.id,email:session.user.email,avatar:profile?.avatar_path?await sign(profile.avatar_path):null},cases:cases||[],scans,capabilities};setContext(latest);return latest;
  }
  // Reuse the existing owner-scoped upload/save flow, then enrich that same record.
  // Keep the saved ID after provider failures so retries never create duplicate records.
  let pendingAnalysis:{key:string;caseId:string;path:string;requestId:string;id?:string}|undefined;
  analyzeRef.current=async(input,progress)=>{
   const inputKey=JSON.stringify(input);
   if(!pendingAnalysis||pendingAnalysis.key!==inputKey){
    const {data,error}=await supabase.from('skin_cases').insert({title:input.title,body_area:input.bodySite}).select().single();if(error)throw error;
    pendingAnalysis={key:inputKey,caseId:data.id,path:`${session.user.id}/${data.id}/${makeId()}`,requestId:makeId()};
   }
   if(!pendingAnalysis.id){
    const blob=await (await fetch(input.imageBase64)).blob();
    const job=pendingAnalysis;
    await saveScanPhotos([{path:job.path,captured_at:new Date().toISOString()}],async()=>{const {error}=await bucket.upload(job.path,blob,{contentType:'image/jpeg',upsert:true});if(error)throw error;},async photos=>{const saved=await api('/scans',{case_id:job.caseId,request_id:job.requestId,notes:input.description,images:photos});job.id=saved.id;return saved;},paths=>bucket.remove(paths));
   }
   progress('Gemini is reviewing the uploaded photo…');
   const result=await api('/scans/analyze',{...input,scanId:pendingAnalysis.id});
   const refreshed=await load();
   frame.current?.contentWindow?.postMessage({studioApply:refreshed},location.origin);
   return refreshed.scans.find((row:ScanRecord)=>row.id===result.data.id);
  };
  async function message(event:MessageEvent){
   if(event.source!==frame.current?.contentWindow||event.origin!==location.origin)return;
   if(event.data?.studioReady){
    const doc=frame.current?.contentDocument;if(!doc)return;
    const style=doc.createElement('style');style.textContent=clinicalCss;doc.head.append(style);
    const scan=doc.createElement('div'),reports=doc.createElement('div');scan.dataset.reactClinical='';reports.dataset.reactClinical='';
    doc.getElementById('view-scan')?.append(scan);doc.getElementById('view-reports')?.append(reports);setHosts({scan,reports});return;
   }
   if(event.data?.studioSelected){setSelectedId(event.data.studioSelected);return;}
   if(!event.data?.rpc)return;
   const {id,action,payload}=event.data;
   try{
    let result:unknown;
    if(action==='load')result=await load();
    else if(action==='logout'){const {error}=await supabase.auth.signOut();if(error)throw error;location.replace(location.pathname);return;}
    else if(action==='profile'){
     let path=payload.avatar_path||null;const file=payload.file as File|undefined;
     if(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Use a JPEG, PNG or WebP under 5 MB.');path=`${session.user.id}/profile/${makeId()}`;const {error}=await bucket.upload(path,file);if(error)throw error;}
     const row={user_id:session.user.id,display_name:payload.name,city:payload.city,phone:payload.phone,street:payload.street,notes:payload.notes,language:payload.language,avatar_path:path,updated_at:new Date().toISOString()};
     const {error}=await supabase.from('patient_profiles').upsert(row);if(error)throw error;const profile={...row,email:session.user.email,avatar:path?await sign(path):null};result=latest?{...latest,profile}:await load();latest=result;setContext(latest);
    }else if(action==='scan'){
     const files=payload.files as File[];
     if(!files?.length||files.length>3)throw new Error('Choose 1 to 3 photos.');
     if(files.some(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024))throw new Error('Each photo must be JPEG, PNG or WebP, up to 5 MB.');
     let caseId=payload.case_id;
     if(!caseId){const {data,error}=await supabase.from('skin_cases').insert({title:payload.title||'Skin observation',body_area:'Not specified'}).select().single();if(error)throw error;caseId=data.id;}
     const images=files.map((_,index)=>({path:`${session.user.id}/${caseId}/${makeId()}`,captured_at:payload.dates[index]}));
     const progress=(label:string,value?:number)=>event.source===frame.current?.contentWindow &&
      frame.current?.contentWindow?.postMessage({rpcProgress:true,id,label,value},location.origin);
     let uploaded=0;
     progress('Uploading photos',0);
     await saveScanPhotos(
      images,
      async (path,index)=>{
       const {error}=await bucket.upload(path,files[index]);
       if(error)throw error;
       progress('Uploading photos', Math.round(100 * ++uploaded / images.length));
      },
      photos=>{
       progress('Checking photos and preparing report');
       return api('/scans',{case_id:caseId,request_id:payload.request_id,notes:payload.notes,images:photos});
      },
      paths=>bucket.remove(paths),
     );
     result=await load();
    }else if(action==='deleteScan'){
     await api(`/scans/${encodeURIComponent(payload.id)}`,undefined,false,'DELETE');
     const deleted=latest?.scans.find((row:{id:string})=>row.id===payload.id);
     deleted?.images.forEach((image:{path:string})=>signed.delete(image.path));
     if(latest)latest={...latest,scans:latest.scans.filter((row:{id:string})=>row.id!==payload.id)};
     if(latest)setContext(latest);
     result={ok:true};
    }else if(action==='clinics')result=await api('/clinics?city='+encodeURIComponent(payload.city));
    else if(action==='chat')result=await api('/chat',payload);
    else if(action==='pdf'){const blob=await api(`/scans/${encodeURIComponent(payload.id)}/pdf?progression=${Boolean(payload.progression)}`,undefined,true) as Blob;const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='dermaguard-report.pdf';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);result={ok:true};}
    else throw new Error('Unknown action');
    frame.current?.contentWindow?.postMessage({rpcResult:true,id,result},location.origin);
   }catch(error){frame.current?.contentWindow?.postMessage({rpcResult:true,id,error:error instanceof Error?error.message:'Request failed'},location.origin);}
  }
  window.addEventListener('message',message);return()=>window.removeEventListener('message',message);
 },[session.user.id,session.user.email]);
 return <><iframe style={{display:"block",position:"fixed",inset:0,width:"100%",height:"100%"}} ref={frame} title="DermaGuard studio" srcDoc={html} className="h-[100dvh] w-full border-0"/>{hosts&&<>{createPortal(<ScanStudioView analyze={(input,progress)=>analyzeRef.current(input,progress)} onNavigate={navigate} onScanComplete={scan=>setSelectedId(scan.id)}/>,hosts.scan)}{createPortal(<HealthReportView context={context} selectedId={selectedId} onSelect={setSelectedId} onNavigate={navigate} onPrint={()=>{navigate('reports');frame.current?.contentWindow?.print();}}/>,hosts.reports)}</>}</>;
}
