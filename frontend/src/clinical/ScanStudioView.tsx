import { useRef, useState } from 'react';
import { Activity, ArrowLeft, Camera, Layers, RefreshCw, Upload } from 'lucide-react';
import type { AnalysisInput, ScanRecord } from './types';

const symptoms = ['Recent edge darkening','Mild itching','Occasional bleeding on contact','Size expansion over 2 months','Dry flaking or roughness','Pearly translucent sheen'];
const presets = [
 {name:'Melanoma',title:'Posterior Back Pigmented Lesion',site:'Upper Back / Scapular'},
 {name:'Basal Cell',title:'Malar Pearly Papule',site:'Right Cheek (Face)'},
 {name:'Nevus',title:'Volar Forearm Regular Nevus',site:'Left Forearm'},
 {name:'Eczema',title:'Flexural Erythematous Rash',site:'Inner Elbow Fold'},
];
export async function compressPhoto(file: File): Promise<string> {
 if (!['image/jpeg','image/png','image/webp','image/heic','image/heif'].includes(file.type)) throw Error('Upload a JPEG, PNG, WebP or browser-supported HEIC photo.');
 if (file.size > 20 * 1024 * 1024) throw Error('Choose a photo under 20 MB.');
 const url = await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Could not read this photo.'));reader.onload=()=>resolve(String(reader.result));reader.readAsDataURL(file);});
 const image = await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('This browser cannot decode this photo. Export it to JPEG and upload again.'));img.src=url;});
 if(image.naturalWidth<128||image.naturalHeight<128) throw Error('Use a photo at least 128 pixels wide and high.');
 if(image.naturalWidth*image.naturalHeight>25_000_000) throw Error('Choose a photo under 25 megapixels.');
 const scale=Math.min(1,1024/Math.max(image.naturalWidth,image.naturalHeight));
 const canvas=document.createElement('canvas');canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);
 const context=canvas.getContext('2d');if(!context)throw Error('Image resizing is unavailable.');
 context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
 return canvas.toDataURL('image/jpeg',0.85);
}
export function ScanStudioView({ analyze, onNavigate, onScanComplete }: {
 analyze:(input:AnalysisInput,onProgress:(label:string)=>void)=>Promise<ScanRecord>;
 onNavigate:(view:string)=>void;onScanComplete:(scan:ScanRecord)=>void;
}) {
 const [selectedImage,setImage]=useState('');const [presetType,setPreset]=useState('custom');
 const [imageSize,setImageSize]=useState({width:4,height:3});
 const [title,setTitle]=useState('');const [bodySite,setSite]=useState('Posterior Upper Back');
 const [description,setDescription]=useState('');const [selectedSymptoms,setSymptoms]=useState<string[]>([]);
 const [record,setRecord]=useState<ScanRecord|null>(null);const [showHeatmap,setOverlay]=useState(true);
 const [isAnalyzing,setAnalyzing]=useState(false);const [preparing,setPreparing]=useState(false);
 const [error,setError]=useState('');const [stage,setStage]=useState('');const capture=useRef<HTMLInputElement>(null);
 const activeResult=record?.report.analysis;
 async function upload(file?:File){if(!file)return;setError('');setImage('');setRecord(null);setPreparing(true);try{const data=await compressPhoto(file);setImage(data);setPreset('custom');}catch(e){setError((e as Error).message);}finally{setPreparing(false);}}
 function toggleSymptom(sym:string){setSymptoms(old=>old.includes(sym)?old.filter(x=>x!==sym):[...old,sym]);setRecord(null);}
 async function runAnalysis(){if(!selectedImage||isAnalyzing)return;setAnalyzing(true);setError('');setRecord(null);setStage('Saving private photo…');try{const scan=await analyze({imageBase64:selectedImage,presetType,bodySite,title:title.trim()||'Skin review',description,symptoms:selectedSymptoms},setStage);setRecord(scan);onScanComplete(scan);}catch(e){setError((e as Error).message);}finally{setAnalyzing(false);}}
 const disabled=isAnalyzing||preparing;
 const reviewStyle=activeResult?.reviewPriority==='Urgent'?'bg-rose-50/70 border-rose-200':activeResult?.reviewPriority==='Prompt'?'bg-amber-50/70 border-amber-200':'bg-slate-50 border-slate-200';
 const region=activeResult?.region;
 return <div className="clinical-workspace flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-6xl mx-auto w-full space-y-6">
  <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 pb-4"><div><p className="clinical-kicker">CLINICAL WORKSPACE / SCAN STUDIO</p><h1 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight">Dermoscopic Lesion Evaluator &amp; Explainable AI</h1></div><button className="clinical-secondary" onClick={()=>onNavigate('home')}><ArrowLeft size={14}/>Dashboard</button></header>
  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
   <div className="lg:col-span-5 space-y-4">
    <div className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 shadow-sm">
     {selectedImage?<img src={selectedImage} onLoad={e=>setImageSize({width:e.currentTarget.naturalWidth,height:e.currentTarget.naturalHeight})} className="w-full h-full object-contain" alt="Uploaded skin photo for evaluation"/>:<div className="h-full flex flex-col items-center justify-center gap-3 text-slate-200 text-sm"><Camera size={32}/>{preparing?'Preparing photo…':'Upload a skin photo to begin'}</div>}
     {activeResult&&showHeatmap&&!isAnalyzing&&region&&<svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox={`0 0 ${imageSize.width} ${imageSize.height}`} preserveAspectRatio="xMidYMid meet" aria-label="Model-suggested review region"><rect x={region[1]*imageSize.width/1000} y={region[0]*imageSize.height/1000} width={(region[3]-region[1])*imageSize.width/1000} height={(region[2]-region[0])*imageSize.height/1000} fill="none" stroke="#67e8f9" strokeWidth="2" strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/></svg>}
     {activeResult&&region&&<button onClick={()=>setOverlay(x=>!x)} className="absolute top-2 right-2 flex gap-1 items-center bg-black/80 px-2 py-1 text-white text-xs rounded-lg"><Layers size={12}/>{showHeatmap?'Hide':'Show'} region</button>}
     {isAnalyzing&&<div className="absolute inset-0 bg-slate-950/60 flex flex-col items-center justify-center gap-3 text-white text-center p-4" role="status"><div className="scan-laser"/><Activity className="animate-spin" size={28}/><strong>Evaluating visible features…</strong><span className="text-xs">{stage}</span><span className="text-[10px] text-slate-200">Waiting for the server; no simulated completion percentage.</span></div>}
     <div className="absolute bottom-2 left-2 right-2 bg-black/80 backdrop-blur-md p-1.5 rounded-xl flex flex-wrap items-center justify-center gap-1.5 text-[10px] text-white"><span>Context presets:</span>{presets.map(p=><button key={p.name} disabled={disabled} className={'px-1.5 py-1 rounded '+(presetType===p.name?'bg-pink-700':'hover:bg-slate-700')} onClick={()=>{setPreset(p.name);setTitle(p.title);setSite(p.site);setRecord(null);}}>{p.name}</button>)}</div>
    </div>
    <div className="flex gap-2"><label className={'clinical-secondary flex-1 justify-center '+(disabled?'opacity-50':'cursor-pointer')}><Upload size={14}/>Upload New Skin Photo<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" disabled={disabled} onChange={e=>{void upload(e.target.files?.[0]);e.target.value='';}}/></label><button disabled={disabled} className="clinical-secondary" onClick={()=>capture.current?.click()}><Camera size={14}/>Capture</button><input ref={capture} className="sr-only" type="file" accept="image/*" capture="environment" disabled={disabled} onChange={e=>{void upload(e.target.files?.[0]);e.target.value='';}}/></div>
    <p className="text-xs text-slate-600 leading-relaxed">Evaluation sends this photo and its lesion notes to Google Gemini. Context presets fill the form; they do not choose a diagnosis. Region outlines are model suggestions, not validated attention heatmaps.</p>
   </div>
   <div className="lg:col-span-7 space-y-4">
    {activeResult?<section className={`p-5 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${reviewStyle}`} aria-live="polite"><div><p className="clinical-kicker">VISUAL REVIEW · {activeResult.reviewPriority.toUpperCase()} REVIEW</p><h2 className="text-xl font-bold text-slate-950">{activeResult.condition}</h2><p className="text-xs text-slate-700 mt-2 leading-relaxed">{activeResult.explanation.primarySummary}</p></div><div className="shrink-0 text-right"><p className="text-xs">Diagnostic confidence</p><p className="font-mono text-xl font-bold">Not calibrated</p><p className="text-[10px] text-slate-600">Gemini visual review</p></div></section>:<section className="p-5 rounded-xl border border-slate-200 bg-slate-50"><p className="clinical-kicker">OBSERVATION RESULT</p><h2 className="font-bold text-lg">Ready for image evaluation</h2><p className="text-xs text-slate-600 mt-2">Upload a photo, add the location and changes, then evaluate. Image-specific findings will appear here.</p></section>}
    <section><h2 className="clinical-kicker mb-2">ABCDE METRIC BREAKDOWN</h2><div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{(['asymmetry','border','color','diameter'] as const).map((key,i)=>{const metric=activeResult?.abcde[key];return <article key={key} className="bg-white p-2.5 rounded-xl border border-slate-200"><div className="flex justify-between gap-2 text-xs font-bold"><h3>{['A · Asymmetry','B · Border Irregularity','C · Color Variegation','D & E · Diameter / Evolution'][i]}</h3>{key==='color'?<span className="flex gap-1">{activeResult?.abcde.color.palette.map(hex=><span key={hex} className="w-2.5 h-2.5 rounded-full border border-slate-300" style={{background:hex}} title={hex}/>)}</span>:<span className="font-mono text-[10px] shrink-0">{key==='diameter'?'Scale required':metric?.verdict||'Pending'}</span>}</div><p className="text-xs text-slate-600 mt-2 leading-relaxed">{metric?.details||'Awaiting evaluation of the uploaded image.'}</p>{key==='diameter'&&activeResult&&<p className="text-xs text-slate-600 mt-2">{activeResult.abcde.evolution.details}</p>}</article>;})}</div></section>
    <fieldset disabled={disabled} className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="text-xs font-semibold">Lesion Label<input className="clinical-field" value={title} onChange={e=>{setTitle(e.target.value);setRecord(null);}} maxLength={160}/></label><label className="text-xs font-semibold">Anatomical Site<select className="clinical-field" value={bodySite} onChange={e=>{setSite(e.target.value);setRecord(null);}}>{['Posterior Upper Back',...presets.map(x=>x.site),'Lower Extremity / Leg','Other / Not specified'].map(x=><option key={x}>{x}</option>)}</select></label></div><label className="block text-xs font-semibold">Describe Lesion &amp; Changes<textarea rows={2} className="clinical-field" value={description} onChange={e=>{setDescription(e.target.value);setRecord(null);}} maxLength={2000} placeholder="Describe discoloration, expansion, rough texture, bleeding and when changes started."/></label><div><p className="text-xs font-semibold mb-2">Observed Symptoms &amp; Indicators</p><div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">{symptoms.map(sym=><button key={sym} type="button" aria-pressed={selectedSymptoms.includes(sym)} onClick={()=>toggleSymptom(sym)} className={`text-left text-[10px] border rounded-lg p-2 ${selectedSymptoms.includes(sym)?'bg-pink-50 border-pink-300 text-pink-900 font-bold':'bg-white border-slate-200'}`}>{selectedSymptoms.includes(sym)?'✓ ':''}{sym}</button>)}</div></div><div className="pt-2 flex flex-wrap items-center gap-3"><button disabled={!selectedImage||disabled} onClick={()=>void runAnalysis()} className="clinical-primary flex-1 justify-center"><RefreshCw size={14} className={isAnalyzing?'animate-spin':''}/>{isAnalyzing?'Analyzing Lesion…':'Evaluate Skin Lesion'}</button>{activeResult&&<button className="clinical-secondary" onClick={()=>onNavigate('reports')}>Generate Report</button>}</div></fieldset>
    {error&&<p role="alert" className="p-3 text-sm border border-rose-300 bg-rose-50 text-rose-900">{error}</p>}
    {activeResult&&<div className="border-t border-slate-200 pt-3 text-xs text-slate-600 space-y-2">{activeResult.limitations.map(x=><p key={x}>{x}</p>)}<p>{record?.report.notice}</p></div>}
   </div>
  </div>
 </div>;
}
