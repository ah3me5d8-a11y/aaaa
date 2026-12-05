/* قراءة البطاقة محليًا: Tesseract.js + OpenCV.js من مجلد vendor/ على نفس الموقع.
   لا API ولا مفاتيح ولا إرسال صور لأي جهة. تعمل على GitHub Pages كما هي. */
const LOCAL_OCR={vendor:"vendor/",minConf:55,
 SUPABASE_URL:"",        // https://xxxx.supabase.co
 SUPABASE_ANON_KEY:"",   // مفتاح anon العام فقط (محميّ بـ RLS). لا تضع service_role أبدًا
 TABLE:"applicants"};
//<<OCRLOGIC
const GOVN={"01":"القاهرة","02":"الإسكندرية","03":"بورسعيد","04":"السويس","11":"دمياط","12":"الدقهلية","13":"الشرقية","14":"القليوبية","15":"كفر الشيخ","16":"الغربية","17":"المنوفية","18":"البحيرة","19":"الإسماعيلية","21":"الجيزة","22":"بني سويف","23":"الفيوم","24":"المنيا","25":"أسيوط","26":"سوهاج","27":"قنا","28":"أسوان","29":"الأقصر","31":"البحر الأحمر","32":"الوادي الجديد","33":"مطروح","34":"شمال سيناء","35":"جنوب سيناء","88":"خارج الجمهورية"};
const nidCands=t=>[...new Set((dig(t).replace(/[\s\-.,:]/g,"").match(/[23]\d{13}/g))||[])].filter(n=>nidOK(n));
function voteNid(reads){const cnt={};reads.forEach(t=>nidCands(t).forEach(n=>cnt[n]=(cnt[n]||0)+1));const e=Object.entries(cnt).sort((a,b)=>b[1]-a[1]),W=[];
 if(!e.length){W.push("لم يُقرأ رقم قومي صالح: أعد التصوير أو اكتبه يدويًا.");return{nid:"",level:"none",W};}
 if(e.length>1&&e[0][1]===e[1][1]){W.push("قراءات مختلفة للرقم القومي: الخانة فارغة.");return{nid:"",level:"none",W};}
 if(e[0][1]>=2)return{nid:e[0][0],level:"high",W};
 W.push("الرقم القومي قُرئ مرة واحدة فقط، راجعه.");return{nid:e[0][0],level:"low",W};}
const AR=l=>(l.match(/[\u0600-\u06FF]/g)||[]).length;
const HDR=/جمهور|العربي|بطاق|تحقيق|الشخصي|القوم|مصر العربية/;
const cleanAr=s=>s.replace(/[^\u0600-\u06FF0-9٠-٩\s،\-\/]/g," ").replace(/\s+/g," ").trim();
function parseFront(lines){const c=lines.map(l=>({t:cleanAr(l.text),c:l.conf})).filter(l=>AR(l.t)>=3&&AR(l.t)/l.t.replace(/\s/g,"").length>=.6&&!HDR.test(l.t));
 const avg=a=>a.length?Math.round(a.reduce((s,x)=>s+x.c,0)/a.length):0,n=c.slice(0,2),ad=c.slice(2,4);
 return{name:n.map(x=>x.t).join(" "),nameConf:avg(n),addr:ad.map(x=>x.t).join(" ، "),addrConf:avg(ad)};}
const realDate=s=>{const m=/^(\d{4})\/(\d{2})\/(\d{2})$/.exec(s);if(!m)return false;const d=new Date(+m[1],+m[2]-1,+m[3]);return d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3];};
function dates(t){const s=dig(t),o=[],re=/(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})|(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})/g;let m;
 while((m=re.exec(s))){const d=normDate(m[0]);if(realDate(d))o.push(d);}return o;}
function pickExpiry(t){const d=dates(t).filter(x=>+x.slice(0,4)>=2000&&+x.slice(0,4)<=2100).sort();return d.length?d[d.length-1]:"";}
//<<END
//<<CVCORE
const _d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function orderQuad(P){const s=P.map(p=>p.x+p.y),d=P.map(p=>p.x-p.y),tl=P[s.indexOf(Math.min(...s))],br=P[s.indexOf(Math.max(...s))],tr=P[d.indexOf(Math.max(...d))],bl=P[d.indexOf(Math.min(...d))];
 return _d(tl,tr)>=_d(tl,bl)?[tl,tr,br,bl]:[bl,tl,tr,br];}
function findQuad(cv,edge,area){const cs=new cv.MatVector(),h=new cv.Mat();let best=null,ba=0;
 try{cv.findContours(edge,cs,h,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE);
  for(let i=0;i<cs.size();i++){const ct=cs.get(i),a=cv.contourArea(ct);if(a>ba&&a>area*.2){const hull=new cv.Mat();cv.convexHull(ct,hull,false,true);const per=cv.arcLength(hull,true);let ap=null;for(const f of[.02,.03,.045,.06]){const q=new cv.Mat();cv.approxPolyDP(hull,q,f*per,true);if(q.rows===4){ap=q;break;}q.delete();}hull.delete();if(ap){if(best)best.delete();best=ap;ba=a;}}ct.delete();}
  return best?[0,1,2,3].map(i=>({x:best.data32S[i*2],y:best.data32S[i*2+1]})):null;}
 finally{cs.delete();h.delete();if(best)best.delete();}}
function cvWarpMat(cv,src){const g=new cv.Mat(),b=new cv.Mat(),e=new cv.Mat(),t=new cv.Mat(),k=cv.Mat.ones(3,3,cv.CV_8U);
 try{cv.cvtColor(src,g,cv.COLOR_RGBA2GRAY);cv.GaussianBlur(g,b,new cv.Size(5,5),0);const area=src.rows*src.cols;
  cv.Canny(b,e,50,150);cv.dilate(e,e,k);let q=findQuad(cv,e,area);
  if(!q){cv.threshold(b,t,0,255,cv.THRESH_BINARY+cv.THRESH_OTSU);q=findQuad(cv,t,area);}
  if(!q)return null;const[A,B,C,D]=orderQuad(q),W=1400,H=880;
  const s=cv.matFromArray(4,1,cv.CV_32FC2,[A.x,A.y,B.x,B.y,C.x,C.y,D.x,D.y]),dst=cv.matFromArray(4,1,cv.CV_32FC2,[0,0,W,0,W,H,0,H]),M=cv.getPerspectiveTransform(s,dst),o=new cv.Mat();
  cv.warpPerspective(src,o,M,new cv.Size(W,H));s.delete();dst.delete();M.delete();return o;}
 finally{[g,b,e,t,k].forEach(m=>m.delete());}}
//<<END
const OC=window.OCR_STATE={prev:{},W:[],cancel:0};
const loadScript=src=>new Promise((r,j)=>{if([...document.scripts].some(s=>s.src===src))return r();const s=document.createElement("script");s.src=src;s.onload=r;s.onerror=()=>j(new Error("تعذّر تحميل "+src));document.head.appendChild(s);});
const V=()=>new URL(LOCAL_OCR.vendor,location.href).href;
async function loadCV(){try{await loadScript(V()+"opencv.js");
 await new Promise(r=>{if(window.cv&&cv.Mat)return r();if(window.cv)cv.onRuntimeInitialized=r;const t=setInterval(()=>{if(window.cv&&cv.Mat){clearInterval(t);r();}},100);setTimeout(()=>{clearInterval(t);r();},60000);});}catch(e){}
 return !!(window.cv&&cv.Mat);}
async function toCanvas(b){const im=await createImageBitmap(b),c=document.createElement("canvas");c.width=im.width;c.height=im.height;c.getContext("2d").drawImage(im,0,0);return c;}
function cvWarp(c){const s=cv.imread(c);try{const o=cvWarpMat(cv,s);if(!o)return null;const k=document.createElement("canvas");cv.imshow(k,o);o.delete();return k;}finally{s.delete();}}
function enhance(c,useCV){if(useCV){const s=cv.imread(c),g=new cv.Mat(),o=new cv.Mat();try{cv.cvtColor(s,g,cv.COLOR_RGBA2GRAY);const cl=new cv.CLAHE(2.5,new cv.Size(8,8));cl.apply(g,o);cl.delete();const k=document.createElement("canvas");cv.imshow(k,o);return k;}finally{s.delete();g.delete();o.delete();}}
 const k=document.createElement("canvas"),sc=c.width<1400?1400/c.width:1;k.width=c.width*sc;k.height=c.height*sc;const x=k.getContext("2d");x.filter="grayscale(1) contrast(1.5)";x.drawImage(c,0,0,k.width,k.height);return k;}
function binarize(c,sc){const k=document.createElement("canvas");k.width=Math.round(c.width*sc);k.height=Math.round(c.height*sc);const x=k.getContext("2d");x.drawImage(c,0,0,k.width,k.height);
 const id=x.getImageData(0,0,k.width,k.height),p=id.data,n=p.length/4,hist=new Array(256).fill(0),g=new Uint8Array(n);
 for(let i=0;i<n;i++){g[i]=(p[i*4]*.299+p[i*4+1]*.587+p[i*4+2]*.114)|0;hist[g[i]]++;}
 let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];let sB=0,wB=0,mx=0,th=127;for(let t=0;t<256;t++){wB+=hist[t];if(!wB)continue;const wF=n-wB;if(!wF)break;sB+=t*hist[t];const mB=sB/wB,mF=(sum-sB)/wF,v=wB*wF*(mB-mF)**2;if(v>mx){mx=v;th=t;}}
 for(let i=0;i<n;i++){const v=g[i]>th?255:0;p[i*4]=p[i*4+1]=p[i*4+2]=v;p[i*4+3]=255;}x.putImageData(id,0,0);return k;}
const rot180=c=>{const k=document.createElement("canvas");k.width=c.width;k.height=c.height;const x=k.getContext("2d");x.translate(c.width,c.height);x.rotate(Math.PI);x.drawImage(c,0,0);return k;};
const crop=(c,y0,h)=>{const k=document.createElement("canvas");k.width=c.width;k.height=Math.round(c.height*h);k.getContext("2d").drawImage(c,0,Math.round(c.height*y0),c.width,k.height,0,0,k.width,k.height);return k;};
const WORK={};
async function getW(k){if(WORK[k])return WORK[k];await loadScript(V()+"tesseract.min.js");
 return WORK[k]=await Tesseract.createWorker(k==="ae"?["ara","eng"]:"eng",1,{workerPath:V()+"worker.min.js",corePath:V()+"core",langPath:V()+"lang",workerBlobURL:false,gzip:true});}
async function rec(w,c,psm,wl){await w.setParameters({tessedit_pageseg_mode:psm,tessedit_char_whitelist:wl||""});const{data}=await w.recognize(c);
 const lines=data.lines&&data.lines.length?data.lines.map(l=>({text:l.text,conf:l.confidence})):data.text.split("\n").filter(Boolean).map(t=>({text:t,conf:data.confidence}));
 const wc=(data.words||[]).map(x=>x.confidence);return{text:data.text,lines,conf:wc.length?Math.round(wc.reduce((a,b)=>a+b,0)/wc.length):Math.round(data.confidence)};}
const WL="٠١٢٣٤٥٦٧٨٩0123456789",UI={};
function ui(){if(UI.box)return;const box=document.createElement("div");box.className="card";box.innerHTML=`<h2>القراءة المحلية (بدون API)</h2><div id="ocS" class="msg">ارفع صورة البطاقة وتبدأ القراءة تلقائيًا.</div><div id="ocC"></div>
<label>المحافظة (من الرقم القومي)</label><input id="ocGov"><div class="row"><button id="ocRe">إعادة القراءة</button><button class="p" id="ocSave">تأكيد وحفظ في Supabase</button></div><div id="ocM"></div>
<div class="msg w">الصور تُعالَج داخل متصفحك فقط ولا تُرفع ولا تُحفظ. لا يُحفظ شيء إلا بعد تأكيدك.</div>`;
 $("nameAr").closest(".card").insertAdjacentElement("afterend",box);UI.box=box;UI.s=$("ocS");UI.c=$("ocC");UI.m=$("ocM");
 $("ocRe").onclick=()=>window.runLocalOCR();$("ocSave").onclick=save;}
const setIf=(id,v)=>{const e=$(id);if(v&&(!e.value||e.value===OC.prev[id])){e.value=v;OC.prev[id]=v;}};
const pct=(l,c)=>`<div class="msg ${c>=LOCAL_OCR.minConf?"o":"w"}">${l}: ${c}% ${c>=LOCAL_OCR.minConf?"✓":"⚠ راجع"}</div>`;
async function readNid(variants,wA,wE,reads){
 for(let vi=0;vi<variants.length;vi++){const e=variants[vi],att=[()=>rec(wA,crop(e,.62,.36),"7",WL),()=>rec(wA,binarize(crop(e,.62,.36),2),"7",WL),()=>rec(wE,binarize(crop(e,.62,.36),2),"7","0123456789"),()=>rec(wA,crop(e,.55,.3),"6",WL),()=>rec(wA,e,"6","")];
  for(let i=0;i<att.length;i++){if(OC.cancel)return voteNid(reads);UI.s.textContent=`قراءة الرقم القومي: صورة ${vi+1}/${variants.length} محاولة ${i+1}/${att.length}`;reads.push((await att[i]()).text);if(voteNid(reads).level==="high")return voteNid(reads);}}
 return voteNid(reads);}
async function ocrSide(id){if(!IMG[id])return;ui();UI.s.textContent="جارٍ تحليل الصورة…";UI.c.innerHTML="";const W=[];
 try{const ok=await loadCV(),orig=await toCanvas(IMG[id].blob);let warped=null;
  if(ok){try{warped=cvWarp(orig);}catch(e){}}W.push(...(warped?[]:[ok?"لم تُكتشف حدود البطاقة بوضوح، استُخدمت الصورة كاملة.":"تعذّر تحميل OpenCV، استُخدم تحسين مبسّط."]));
  const en=c=>{try{return enhance(c,ok);}catch{return enhance(c,false);}};
  const variants=warped?[en(warped),en(orig),en(rot180(warped))]:[en(orig),en(rot180(orig))];
  UI.s.textContent="جارٍ تحميل محرك القراءة…";const wA=await getW("ae");
  if(id==="cf"){const wE=await getW("en"),reads=[];
   const n=await readNid(variants,wA,wE,reads);W.push(...n.W);
   let full=await rec(wA,variants[0],"6",""),f=parseFront(full.lines);
   if(f.nameConf<LOCAL_OCR.minConf||f.addrConf<LOCAL_OCR.minConf){UI.s.textContent="القراءة ضعيفة: إعادة محاولة تلقائية…";const f2r=await rec(wA,binarize(variants[0],1.5),"6",""),f2=parseFront(f2r.lines);if(f2.nameConf+f2.addrConf>f.nameConf+f.addrConf){f=f2;full=f2r;}}
   if(n.nid){setIf("nid",n.nid);setIf("birth",nidBirth(n.nid));$("ocGov").value=GOVN[n.nid.slice(7,9)]||"";}
   const printed=dates(full.text).find(d=>+d.slice(0,4)<=new Date().getFullYear()-10);if(n.nid&&printed&&printed!==nidBirth(n.nid))W.push("تاريخ مطبوع يختلف عن تاريخ الميلاد داخل الرقم القومي.");
   if(f.nameConf>=LOCAL_OCR.minConf&&f.name)setIf("nameAr",f.name);else W.push("الاسم غير واضح: اكتبه يدويًا أو أعد التصوير.");
   if(f.addrConf>=LOCAL_OCR.minConf&&f.addr)setIf("addr",f.addr);else W.push("العنوان غير واضح: اكتبه يدويًا أو أعد التصوير.");
   UI.c.innerHTML=`<div class="msg ${n.level==="high"?"o":"w"}">الرقم القومي: ${n.level==="high"?"مؤكَّد (قراءات متطابقة) ✓":n.level==="low"?"قراءة واحدة ⚠ راجع":"غير مقروء ⚠ اكتبه يدويًا"}</div>`+pct("الاسم",f.nameConf)+pct("العنوان",f.addrConf);
   if(n.level==="none")W.push("القراءة ضعيفة: أعد تصوير البطاقة (إضاءة جيدة، بدون انعكاس، كاملة وأفقية).");}
  else{let x="",best=0;for(const[k,c]of[["a",variants[0]],["b",binarize(variants[0],1.5)]]){if(OC.cancel)break;const r=await rec(wA,c,"6","");x=pickExpiry(r.text);best=r.conf;if(x)break;UI.s.textContent="لم يُقرأ التاريخ: إعادة محاولة تلقائية…";}
   if(x){setIf("cardExp",x);UI.c.innerHTML=pct("انتهاء البطاقة",best);}else W.push("لم يُقرأ تاريخ انتهاء البطاقة: اكتبه يدويًا.");}
  UI.s.textContent=OC.cancel?"تم الإيقاف.":"تمت القراءة. راجع البيانات ثم أكّد.";
 }catch(err){UI.s.textContent="فشلت القراءة المحلية: "+(err.message||err);}
 OC.W=[...OC.W.filter(x=>x.id!==id),...W.map(t=>({id,t}))];rebuild(OC.W.map(x=>x.t));}
let busy=0;const pend=new Set();
function kick(){if(busy)return;(async()=>{busy=1;$("go").disabled=true;$("stop").hidden=false;$("go").textContent="جارٍ القراءة…";
 try{while(pend.size&&!OC.cancel){const i=[...pend][0];pend.delete(i);await ocrSide(i);}}finally{busy=0;pend.clear();$("stop").hidden=true;$("go").textContent="استخراج البيانات";$("go").disabled=!(IMG.cf&&IMG.cb);}})();}
const queueOCR=id=>{OC.cancel=0;pend.add(id);kick();};
window.runLocalOCR=()=>{OC.cancel=0;["cf","cb"].forEach(i=>IMG[i]&&pend.add(i));kick();};
window.stopLocalOCR=()=>{OC.cancel=1;pend.clear();};
const _set=setImg;setImg=async function(id,f){await _set(id,f);if(id==="cf"||id==="cb")queueOCR(id);};
$("clr").addEventListener("click",()=>{OC.prev={};OC.W=[];OC.cancel=1;pend.clear();if(UI.box){UI.c.innerHTML="";UI.m.innerHTML="";UI.s.textContent="ارفع صورة البطاقة وتبدأ القراءة تلقائيًا.";}});
$("nid").addEventListener("input",()=>{ui();const v=dig($("nid").value).replace(/\D/g,"");if(v.length===14&&nidOK(v)){$("ocGov").value=GOVN[v.slice(7,9)]||"";if(!$("birth").value||$("birth").value===OC.prev.birth){$("birth").value=nidBirth(v);OC.prev.birth=nidBirth(v);rebuild(OC.W.map(x=>x.t));}}else if(v.length>=14)UI.m.innerHTML='<div class="msg e">الرقم القومي غير صالح التركيب.</div>';});
let armed=0;
async function save(){ui();const L=LOCAL_OCR,d=data();
 if(!L.SUPABASE_URL||!L.SUPABASE_ANON_KEY){UI.m.innerHTML='<div class="msg e">اضبط SUPABASE_URL وSUPABASE_ANON_KEY في أعلى ocr.js.</div>';return;}
 if(!d.nameAr||!/^\d{14}$/.test(d.nid)||!nidOK(d.nid)){UI.m.innerHTML='<div class="msg e">الاسم والرقم القومي الصحيح مطلوبان قبل الحفظ.</div>';return;}
 if(!armed){armed=1;$("ocSave").textContent="اضغط مرة أخرى لتأكيد صحة البيانات والحفظ";return;}
 armed=0;$("ocSave").textContent="تأكيد وحفظ في Supabase";
 try{await loadScript(V()+"supabase.js");const sb=supabase.createClient(L.SUPABASE_URL,L.SUPABASE_ANON_KEY),dt=s=>realDate(normDate(s))?normDate(s).replace(/\//g,"-"):null;
  const row={name_ar:d.nameAr,name_en:d.nameEn||null,address:d.addr||null,national_id:d.nid,birth_date:dt(d.birth),governorate:$("ocGov").value||null,card_expiry:dt(d.cardExp),has_license:d.moto,plate_no:d.plate||null,license_no:$("licNo").value||null,license_expiry:dt(d.licExp),zone:d.zone||null,hire_type:d.hire};
  const{error}=await sb.from(L.TABLE).insert(row);UI.m.innerHTML=error?`<div class="msg e">فشل الحفظ: ${error.message}</div>`:'<div class="msg o">تم الحفظ ✓ (بدون أي صور).</div>';
 }catch(err){UI.m.innerHTML=`<div class="msg e">تعذّر الحفظ: ${err.message||err}</div>`;}}
