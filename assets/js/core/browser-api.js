/* GitHub Pages mode: all inference and records stay in this browser.
   Experimental YOLO model only. Never use for clinical decisions or real patients. */
(function () {
'use strict';
const D = window.DentAI;
const names = ['caries','periapical','bone','impacted','periodontal'];
const risks = ['med','high','med','med','med'];
const classes = Object.fromEntries(names.map((n,i)=>[i,n]));
const meta = { name:'DentAI YOLO11n-Pano (مرورگر، آزمایشی)',version:'1.1.0-experimental',classes,mode:'browser',trained:true,simulated:false };
let database, sessionPromise; const urls = new Map();
function db() {
 if (database) return database;
 database = new Promise((resolve,reject)=>{
  const req=indexedDB.open('DentAI-Pages-v1',1);
  req.onupgradeneeded=()=>{for(const name of ['patients','analyses','notifications','images']) req.result.createObjectStore(name,{keyPath:'id'});};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 }); return database;
}
async function run(store,mode,fn){
 const d=await db(); return new Promise((resolve,reject)=>{
  const tx=d.transaction(store,mode); const req=fn(tx.objectStore(store)); let result;
  req.onsuccess=()=>{result=req.result};req.onerror=()=>reject(req.error);
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('ذخیره در مرورگر ناموفق بود'));
 });
}
const all=s=>run(s,'readonly',o=>o.getAll()); const get=(s,id)=>run(s,'readonly',o=>o.get(id));
const put=(s,obj)=>run(s,'readwrite',o=>o.put(obj)); const del=(s,id)=>run(s,'readwrite',o=>o.delete(id));
const now=()=>new Date().toISOString();
const id=p=>p+'-'+(crypto.randomUUID?crypto.randomUUID().slice(0,8):Math.random().toString(36).slice(2,10)).toUpperCase();
function path(p){return new URL(p.replace(/^\/+/,''),document.baseURI).href;}
function imageUrl(rec){ if(!rec || !rec.id || !rec.imageAvailable) return null; return urls.get(rec.id)||null; }
async function warmUrl(rec){if(!rec.imageAvailable || urls.has(rec.id))return;const img=await get('images',rec.id);if(img&&img.blob)urls.set(rec.id,URL.createObjectURL(img.blob));}
async function model(){
 if(!sessionPromise) sessionPromise=(async()=>{
   if(!window.ort)throw Error('کتابخانه مدل بارگذاری نشد. فایل‌های پوشه assets/vendor را بررسی کنید.');
   ort.env.wasm.numThreads=1; ort.env.wasm.wasmPaths=path('assets/vendor/');
   return ort.InferenceSession.create(path('assets/model/model.onnx'),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
 })().catch(e=>{sessionPromise=null;throw e;});
 return sessionPromise;
}
function overlap(a,b){const x=Math.max(0,Math.min(a.x2,b.x2)-Math.max(a.x1,b.x1)),y=Math.max(0,Math.min(a.y2,b.y2)-Math.max(a.y1,b.y1));const intersection=x*y;return intersection/Math.max(1e-9,(a.x2-a.x1)*(a.y2-a.y1)+(b.x2-b.x1)*(b.y2-b.y1)-intersection);}
async function predict(blob,progress){
 const im=await createImageBitmap(blob);const W=im.width,H=im.height;
 if(W<160||H<160){im.close();throw Error('ابعاد تصویر باید حداقل ۱۶۰ پیکسل باشد.');}
 if(blob.size>12*1024*1024){im.close();throw Error('حجم تصویر بیش از ۱۲ مگابایت است.');}
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=320;const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const scale=Math.min(320/W,320/H),w=Math.round(W*scale),h=Math.round(H*scale),left=Math.round((320-w)/2-0.1),top=Math.round((320-h)/2-0.1);
 ctx.fillStyle='rgb(114,114,114)';ctx.fillRect(0,0,320,320);ctx.drawImage(im,left,top,w,h);im.close();
 const pixels=ctx.getImageData(0,0,320,320).data;const input=new Float32Array(3*320*320),n=320*320;
 for(let i=0;i<n;i++){input[i]=pixels[i*4]/255;input[n+i]=pixels[i*4+1]/255;input[2*n+i]=pixels[i*4+2]/255;}
 progress({pct:30,label:'در حال بارگذاری مدل در مرورگر'});const s=await model();
 progress({pct:55,label:'در حال اجرای مدل در مرورگر'});const start=performance.now();
 const result=await s.run({[s.inputNames[0]]:new ort.Tensor('float32',input,[1,3,320,320])});
 const tensor=result[s.outputNames[0]],data=tensor.data,N=tensor.dims[2];
 if(tensor.dims[1]!==9)throw Error('ساختار خروجی مدل پشتیبانی نمی‌شود.');
 const detections=[];
 for(let i=0;i<N;i++){
  let best=-1,k=-1;for(let j=0;j<5;j++){const v=data[(j+4)*N+i];if(v>best){best=v;k=j;}}
  if(best<0.25)continue;
  const cx=data[i],cy=data[N+i],bw=data[2*N+i],bh=data[3*N+i];
  const box={x1:Math.max(0,Math.min(W,(cx-bw/2-left)/scale)),y1:Math.max(0,Math.min(H,(cy-bh/2-top)/scale)),x2:Math.max(0,Math.min(W,(cx+bw/2-left)/scale)),y2:Math.max(0,Math.min(H,(cy+bh/2-top)/scale)),confidence:best,k};
  if(box.x2>box.x1&&box.y2>box.y1)detections.push(box);
 }
 detections.sort((a,b)=>b.confidence-a.confidence);const keep=[];
 for(const b of detections){if(!keep.some(x=>x.k===b.k&&overlap(x,b)>0.5))keep.push(b);if(keep.length>=300)break;}
 const grouped=new Map();
 for(const b of keep){const name=names[b.k];if(!grouped.has(name))grouped.set(name,{conditionId:name,risk:risks[b.k],confidence:b.confidence,status:'suspected',region:null,teeth:[],boxes:[],simulated:false});grouped.get(name).boxes.push({x:b.x1/W,y:b.y1/H,w:(b.x2-b.x1)/W,h:(b.y2-b.y1)/H,label:name,confidence:b.confidence});}
 const findings=[...grouped.values()].map(f=>({...f,count:f.boxes.length,maxConfidence:f.confidence}));
 return {findings,W,H,inferenceMs:Math.round(performance.now()-start)};
}
const api={
 baseUrl:'',url:path,imageUrl,
 async health(){try{await model();return {ok:true,mode:'browser',model:{...meta,loaded:true}};}catch(e){return {ok:false,mode:'down',error:e.message,model:{loaded:false}};}},
 async analyze(req,onProgress){
  const progress=onProgress||(()=>{});if(!req||!req.blob)throw Error('تصویری برای تحلیل انتخاب نشده است.');
  const r=await predict(req.blob,progress);const aid=id('AN');
  const rec={id:aid,analysisId:aid,createdAt:now(),patientId:req.patientId||null,status:'completed',modality:'unknown',fileName:req.fileName||'image.jpg',imageMeta:{name:req.fileName,width:r.W,height:r.H,size:req.blob.size,mime:req.blob.type},rotation:0,quality:req.quality||null,model:meta,findings:r.findings,notEvaluated:['gingivitis','plaque','calculus','fracture','enamel'],teeth:{},inferenceMs:r.inferenceMs,imageAvailable:true,source:'model',simulated:false};
  rec.overall=D.analysisModel.overallFromFindings(rec.findings);
  await put('images',{id:aid,blob:req.blob});try{await put('analyses',rec);}catch(e){await del('images',aid);throw e;}
  urls.set(aid,URL.createObjectURL(req.blob));progress({pct:100,label:'تحلیل در مرورگر تکمیل شد',done:true});return rec;
 },
 async getPatients(){return (await all('patients')).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));},
 async createPatient(p){if(!p.name||p.name.trim().length<3)throw Error('نام باید حداقل ۳ نویسه باشد.');const rec={...p,id:id('PT'),createdAt:now(),updatedAt:now()};await put('patients',rec);return rec;},
 async updatePatient(id,p){const old=await get('patients',id);if(!old)throw Error('بیمار پیدا نشد');const rec={...old,...p,id,updatedAt:now()};await put('patients',rec);return rec;},
 async deletePatient(id){await del('patients',id);for(const a of await all('analyses'))if(a.patientId===id){a.patientId=null;await put('analyses',a);}return {ok:true};},
 async getAnalyses(){const a=await all('analyses');await Promise.all(a.map(warmUrl));return a.sort((x,y)=>(y.createdAt||'').localeCompare(x.createdAt||''));},
 async getAnalysis(id){const a=await get('analyses',id);if(!a)throw Error('تحلیل یافت نشد');await warmUrl(a);return a;},
 async deleteAnalysis(id){await del('analyses',id);await del('images',id);if(urls.has(id)){URL.revokeObjectURL(urls.get(id));urls.delete(id);}return {ok:true};},
 async setAnalysisStatus(id,status){const a=await this.getAnalysis(id);a.status=status;await put('analyses',a);return a;},
 async getNotifications(){return (await all('notifications')).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));},
 async addNotification(n){const r={...n,id:id('NT'),createdAt:now(),read:false};await put('notifications',r);return r;},
 async markNotification(nid){for(const n of await all('notifications'))if(nid==='all'||n.id===nid){n.read=true;await put('notifications',n);}return {ok:true};},
 async clearNotifications(){for(const n of await all('notifications'))await del('notifications',n.id);return {ok:true};}
};
D.api=api;
})();
