import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {createVisionApp} from './vision.js';

const userId='11111111-1111-4111-8111-111111111111',scanId='22222222-2222-4222-8222-222222222222',caseId='33333333-3333-4333-8333-333333333333';
const photo=await sharp({create:{width:128,height:128,channels:3,background:'#947964'}}).jpeg().toBuffer();
const metric={details:'Visible photo description.',verdict:'Needs review'};
const findings={condition:'Pigmented area for review',reviewPriority:'Prompt',explanation:{primarySummary:'Visible uneven pigmentation.',colorVariation:'Brown tones.'},abcde:{asymmetry:metric,border:metric,color:{...metric,palette:['#947964']},diameter:metric,evolution:metric},recommendations:['Discuss changes with a clinician.'],limitations:['Single uncalibrated photograph.'],region:[100,100,700,800]};
const payload={scanId,imageBase64:'data:image/jpeg;base64,'+photo.toString('base64'),title:'Test lesion',bodySite:'Forearm',description:'Patient notes',symptoms:[]};
const record={id:scanId,case_id:caseId,images:[{path:`${userId}/${caseId}/photo`}],report:{photo_checks:[]}};
async function run(t,{body=payload,token='Bearer test',env={},owner=true,providerStatus=200,providerOutput=findings,quota=true,transient=false}={}){
 const calls=[];
 const fetcher=async(url,options={})=>{
  calls.push({url,options});
  if(url.includes('/auth/'))return Response.json({id:userId});
  if(url.includes('/storage/'))return new Response(photo);
  if(url.includes('/rpc/'))return Response.json(quota);
  if(url.includes('googleapis')&&transient&&calls.filter(c=>c.url.includes('googleapis')).length===1)return new Response('',{status:503});
  if(url.includes('googleapis'))return providerStatus===200?Response.json({candidates:[{content:{parts:[{text:JSON.stringify(providerOutput)}]}}]}):new Response('',{status:providerStatus});
  if(options.method==='PATCH')return Response.json([{...record,...JSON.parse(options.body)}]);
  return Response.json(owner?[record]:[]);
 };
 const app=createVisionApp({env:{SUPABASE_URL:'https://db.example',SUPABASE_SERVICE_ROLE_KEY:'server-only',GEMINI_API_KEY:'test-key',...env},fetcher});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 t.after(()=>{server.closeAllConnections();server.close();});
 const response=await fetch(`http://127.0.0.1:${server.address().port}/api/v1/scans/analyze`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:token}:{})},body:JSON.stringify(body)});
 return {status:response.status,json:await response.json(),calls};
}
test('requires authentication before record or image access',async t=>{const r=await run(t,{token:''});assert.equal(r.status,401);assert.equal(r.calls.length,0);});
test('rejects cross-account record without provider access',async t=>{const r=await run(t,{owner:false});assert.equal(r.status,404);assert.equal(r.calls.some(c=>c.url.includes('googleapis')),false);});
test('missing server key returns explicit unavailable, never a heuristic diagnosis',async t=>{const r=await run(t,{env:{GEMINI_API_KEY:''}});assert.equal(r.status,503);assert.ok(r.json.detail.includes('GEMINI_API_KEY'));assert.equal(r.calls.some(c=>c.options.method==='PATCH'),false);});
test('rejects forged MIME and invalid raster before provider access',async t=>{const r=await run(t,{body:{...payload,imageBase64:'data:image/jpeg;base64,aW52YWxpZA=='}});assert.equal(r.status,415);assert.equal(r.calls.some(c=>c.url.includes('googleapis')),false);});
test('quota failures do not call the provider or create synthetic results',async t=>{const r=await run(t,{quota:false});assert.equal(r.status,429);assert.equal(r.calls.some(c=>c.url.includes('googleapis')),false);});
test('provider quota failure is returned without paid or heuristic fallback',async t=>{const r=await run(t,{providerStatus:429});assert.equal(r.status,429);assert.equal(r.calls.some(c=>c.options.method==='PATCH'),false);});
test('malformed model response never becomes a saved analysis',async t=>{const r=await run(t,{providerOutput:{condition:'unsupported'}});assert.equal(r.status,502);assert.equal(r.calls.some(c=>c.options.method==='PATCH'),false);});
test('valid image-specific review is persisted with honest provenance and null calibration',async t=>{const r=await run(t);assert.equal(r.status,201);assert.equal(r.json.data.report.analysis.confidence,null);assert.equal(r.json.data.report.analysis.abcde.diameter.mm,null);assert.equal(r.json.data.report.analysis.engine,'gemini-3.5-flash-lite');const call=r.calls.find(c=>c.url.includes('googleapis'));assert.ok(JSON.parse(call.options.body).generationConfig.responseJsonSchema);assert.equal(r.json.data.report.analysis.condition,findings.condition);});

test('temporary outage retries the same model once and saves the actual result',async t=>{const r=await run(t,{transient:true});assert.equal(r.status,201);const requests=r.calls.filter(c=>c.url.includes('googleapis'));assert.equal(requests.length,2);assert.equal(requests[0].url,requests[1].url);});
