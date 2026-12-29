/* Browser adapter for the existing Írásműhely 2.19 editor. No server/API upload. */
(() => {
  'use strict';
  const LIB = 'Helyi Írásműhely-könyvtár', NAME='irasmuhely-web-v1';
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('').replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5');
  const validID=x=>typeof x==='string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
  const extensions=['ppt','pptx','pdf','doc','docx','png','jpg','jpeg','gif','heic','tif','tiff','webp','bmp'];
  const mimetype = ext => ({pdf:'application/pdf',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',bmp:'image/bmp',heic:'image/heic',tif:'image/tiff',tiff:'image/tiff'}[ext]||'application/octet-stream');
  let database, audience, pdfLib, librarySignature='';
  const pdfDocs=new Map();
  const api = () => database ||= new Promise((resolve,reject)=>{
    const req=indexedDB.open(NAME,1);
    req.onupgradeneeded=()=>{const d=req.result; d.createObjectStore('revisions',{keyPath:'rev'});d.createObjectStore('media',{keyPath:'key'})};
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('A könyvtár megnyitását egy másik ablak blokkolja.'));
  });
  async function getAll(store){const db=await api();return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
  async function getOne(store,key){const db=await api();return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
  async function putAll(entries){const db=await api();return new Promise((resolve,reject)=>{
    const names=Object.keys(entries);if(!names.length){resolve();return}
    const tx=db.transaction(names,'readwrite');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('A mentés megszakadt.'));for(const n of names)for(const item of entries[n])tx.objectStore(n).put(item)
  })}
  function send(type,value){window.receive(type,value)}
  async function scan(force=false){const all=await getAll('revisions');const parents=new Set(all.map(x=>x.parent));const leaves=all.filter(d=>!parents.has(d.rev)).sort((a,b)=>a.rev.localeCompare(b.rev));const sig=leaves.map(x=>x.rev).join(',');if(force||sig!==librarySignature){librarySignature=sig;send('library',{root:LIB,docs:leaves.map(({parent,...d})=>d),waiting:false})}}
  const bytesTo64=bytes=>{let s='';const a=new Uint8Array(bytes);for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)};
  const from64=s=>{const str=atob(s),a=new Uint8Array(str.length);for(let i=0;i<str.length;i++)a[i]=str.charCodeAt(i);return a};
  const mediaKey=file=>{if(!validID(file?.id)||!extensions.includes(file.ext))throw Error('Érvénytelen melléklet.');return file.id+'.'+file.ext};
  async function saveMedia(file,blob){const key=mediaKey(file);await putAll({media:[{key,blob}]});return file}
  async function getMedia(file){const key=mediaKey(file),item=await getOne('media',key);if(!item)throw Error('A melléklet nem található ezen az eszközön. Importáld a mentését.');return item.blob}
  function pickFiles(accept,multiple=false){
    return new Promise(resolve=>{
      const inp=document.createElement('input');inp.type='file';inp.accept=accept;inp.multiple=multiple;inp.style.cssText='position:fixed;opacity:0;width:1px;height:1px;left:0;top:0;';document.body.append(inp);
      let done=false;const finish=files=>{if(done)return;done=true;inp.remove();resolve(files)};
      inp.addEventListener('change',()=>finish([...inp.files]),{once:true});inp.addEventListener('cancel',()=>finish([]),{once:true});
      inp.click();
    })
  }
  async function attachFiles(files){const prepared=[];for(const f of files){const ext=f.name.split('.').pop().toLowerCase();if(!extensions.includes(ext))throw Error('A fájltípus nem támogatott: '+ext);if(f.size>100*1024*1024)throw Error('A fájl legfeljebb 100 MB lehet.');const meta={id:uuid(),ext,name:f.name};prepared.push({meta,media:{key:mediaKey(meta),blob:new Blob([f],{type:mimetype(ext)})}})}await putAll({media:prepared.map(x=>x.media)});return prepared.map(x=>x.meta)}
  function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000)}
  function dialog(title,content){const d=document.createElement('dialog');d.className='web-dialog';d.style.cssText='max-width:min(620px,94vw);max-height:88dvh;overflow:auto;border:1px solid #acb7ac;border-radius:12px;padding:20px;';const h=document.createElement('h2');h.textContent=title;d.append(h,content);d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();return d}
  function action(parent,label,fn){const b=document.createElement('button');b.textContent=label;b.style.cssText='display:block;width:100%;margin:8px 0;text-align:left;';b.onclick=fn;parent.append(b);return b}
  function line(parent,str){const p=document.createElement('p');p.textContent=str;parent.append(p);return p}
  const cleanCalendar=rows=>{if(!Array.isArray(rows)||!rows.every(x=>typeof x?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&typeof x.name==='string'&&x.name.trim()&&['birthday','anniversary'].includes(x.kind)))throw Error('A személyes naptár fájlformátuma nem megfelelő.');return rows.map(({date,name,kind})=>({date,name,kind}))}
  function mergeCalendar(rows){const old=JSON.parse(localStorage.getItem('recurringEvents219')||'[]');const map=new Map([...old,...cleanCalendar(rows)].map(x=>[x.date+'|'+x.name+'|'+x.kind,x]));localStorage.setItem('recurringEvents219',JSON.stringify([...map.values()]));}
  function validRecord(d){return d&&validID(d.doc)&&validID(d.rev)&&typeof d.body==='string'&&Array.isArray(d.dates)&&d.dates.every(x=>typeof x==='string')&&typeof d.title==='string'&&typeof d.group==='string'&&typeof d.updated==='string'}
  async function backup(){const zip=new JSZip();const dir=zip.folder('Irasmuhely-adatok-v1');
    for(const {parent,...d} of await getAll('revisions'))dir.file(d.doc+'_'+parent+'_'+d.rev+'.json',JSON.stringify(d));
    const mediaDir=dir.folder('Mellekletek');for(const m of await getAll('media'))mediaDir.file(m.key,await m.blob.arrayBuffer());
    dir.file('_web_meta.json',JSON.stringify({format:'irasmuhely-web-v1',calendar:JSON.parse(localStorage.getItem('recurringEvents219')||'[]')}));
    const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'});download(blob,'Irasmuhely-mentes-'+new Date().toISOString().slice(0,10)+'.zip');
  }
  async function importBackup(file){
    if(file.name.toLowerCase().endsWith('.json')){mergeCalendar(JSON.parse(await file.text()));return {docs:0,files:0,calendar:true}}
    const zip=await JSZip.loadAsync(await file.arrayBuffer());const records=[],media=[];let calendarRows=null;
    for(const e of Object.values(zip.files)){
      if(e.dir||e.name.includes('__MACOSX/'))continue;const leaf=e.name.split('/').pop();
      if(leaf==='_web_meta.json'){const meta=JSON.parse(await e.async('string'));if(meta.calendar)calendarRows=cleanCalendar(meta.calendar);continue}
      const recordMatch=leaf.match(/^([0-9a-f-]+)_(start|[0-9a-f-]+)_([0-9a-f-]+)\.json$/i);
      if(recordMatch&&validID(recordMatch[1])&&validID(recordMatch[3])&&(recordMatch[2]==='start'||validID(recordMatch[2]))){
        const d=JSON.parse(await e.async('string'));if(!validRecord(d)||d.doc.toLowerCase()!==recordMatch[1].toLowerCase()||d.rev.toLowerCase()!==recordMatch[3].toLowerCase())throw Error('Hibás írás a mentésben: '+leaf);records.push({...d,parent:recordMatch[2]});continue
      }
      const mediaMatch=leaf.match(/^([0-9a-f-]+)\.([a-z0-9]+)$/i);
      if(e.name.includes('Mellekletek/')&&mediaMatch&&validID(mediaMatch[1])&&extensions.includes(mediaMatch[2])){media.push({key:leaf,blob:new Blob([await e.async('arraybuffer')],{type:mimetype(mediaMatch[2])})})}
    }
    if(!records.length&&!media.length&&!calendarRows)throw Error('Nem található Írásműhely-adatkönyvtár a ZIP-ben.');
    await putAll({revisions:records,media});if(calendarRows)mergeCalendar(calendarRows);await scan(true);return {docs:records.length,files:media.length,calendar:Boolean(calendarRows)}
  }
  function libraryDialog(){
    const body=document.createElement('div');line(body,'A programfájlok frissülnek a webtárhelyről. Az írások és mellékletek csak ezen az eszközön vannak. Automatikus iCloud-szinkron nincs; az iCloud Drive-ba mentett ZIP kézzel vihető át másik készülékre.');
    line(body,'Készíts rendszeresen biztonsági mentést: a böngésző adatainak törlése elveszítheti a helyi könyvtárat.');
    const status=line(body,'');let busy=false;
    const run=fn=>async()=>{if(busy)return;busy=true;status.textContent='Dolgozom…';try{await fn()}catch(err){status.textContent='Hiba: '+err.message}finally{busy=false}};
    action(body,'Biztonsági mentés letöltése (ZIP)',run(async()=>{await backup();status.textContent='A mentés elkészült. Mentsd az iCloud Drive-ba.'}));
    action(body,'Mentés vagy korábbi könyvtár importálása (ZIP)',run(async()=>{const [f]=await pickFiles('.zip,application/zip');if(!f){status.textContent='Nem választottál fájlt.';return}const result=await importBackup(f);status.textContent='Importálva: '+result.docs+' írásváltozat, '+result.files+' melléklet.'}));
    action(body,'Személyes naptár importálása (JSON)',run(async()=>{const [f]=await pickFiles('.json,application/json');if(!f){status.textContent='Nem választottál fájlt.';return}await importBackup(f);status.textContent='A személyes naptár összevonva.';if(typeof calendar==='function'&&mode==='calendar')calendar()}));
    action(body,'Tartós helyi tárolás kérése',run(async()=>{if(!navigator.storage?.persist){status.textContent='Ez a böngésző nem kínálja ezt a beállítást.';return}status.textContent=await navigator.storage.persist()?'Tartós tárolás engedélyezve. Továbbra is készíts mentést.':'A böngésző nem engedélyezte a tartós tárolást.'}));
    const dlg=dialog('Könyvtár és biztonsági mentések',body);action(body,'Bezárás',()=>{if(!busy)dlg.close()});
  }
  async function pdf(file){const key=mediaKey(file);if(pdfDocs.has(key))return pdfDocs.get(key);pdfLib ||= import('./pdfjs/pdf.min.mjs');const lib=await pdfLib;lib.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.min.mjs',location.href).href;const data=new Uint8Array(await (await getMedia(file)).arrayBuffer());const base=new URL('./pdfjs/',location.href).href;const doc=await lib.getDocument({data,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',iccUrl:base+'iccs/',isEvalSupported:false}).promise;pdfDocs.set(key,doc);return doc}
  async function pdfPage(file,index,size=1600){const doc=await pdf(file),page=await doc.getPage(index+1),v=page.getViewport({scale:1}),vp=page.getViewport({scale:size/Math.max(v.width,v.height)}),c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;return c.toDataURL('image/png').split(',')[1]}
  async function thumbnail(file){if(file.ext==='pdf')return pdfPage(file,0,96);const blob=await getMedia(file);const url=URL.createObjectURL(blob);try{const img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=()=>rej(Error('A kép nem jeleníthető meg.'));img.src=url});const scale=96/Math.max(img.naturalWidth,img.naturalHeight);const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL().split(',')[1]}finally{URL.revokeObjectURL(url)}}
  async function openAttachment(file){const blob=await getMedia(file),url=URL.createObjectURL(blob),body=document.createElement('div');const a=document.createElement('a');a.href=url;a.download=file.name;a.textContent='Letöltés / megnyitás: '+file.name;body.append(a);if(blob.type.startsWith('image/')){const img=document.createElement('img');img.src=url;img.alt=file.name;img.style.cssText='display:block;max-width:100%;max-height:60vh;object-fit:contain;';body.append(img)}const dlg=dialog('Melléklet',body);dlg.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),60000));action(body,'Bezárás',()=>dlg.close());}
  function displaySlide(bytes){if(!audience||audience.closed){audience=window.open('','irasmuhely-slide','popup,width=900,height=650');if(!audience)throw Error('A böngésző blokkolta a külön ablakot. Engedélyezd vagy használd a tükrözést.');audience.document.title='Írásműhely – dia';audience.document.body.style.cssText='margin:0;background:#111;display:grid;place-items:center;height:100vh;';const i=audience.document.createElement('img');i.id='slide-image';i.style.cssText='width:100%;height:100vh;object-fit:contain';audience.document.body.append(i)}audience.document.getElementById('slide-image').src='data:image/png;base64,'+bytes;return true}
  async function media(d){let value;switch(d.command){
    case 'pick': case 'pickPDF': case 'pickInline': {const accept=d.command==='pickPDF'?'.pdf':d.command==='pickInline'?'.pdf,image/*':extensions.map(x=>'.'+x).join(',');value=await attachFiles(await pickFiles(accept,d.command!=='pickPDF'));break}
    case 'importInline': {const meta={id:uuid(),name:String(d.name).split(/[\\/]/).pop(),ext:d.ext};const bytes=from64(d.bytes);if(bytes.length>25*1024*1024)throw Error('A fájl legfeljebb 25 MB lehet.');value=await saveMedia(meta,new Blob([bytes],{type:mimetype(meta.ext)}));break}
    case 'thumb': value={bytes:await thumbnail(d.file)};break;
    case 'open': await openAttachment(d.file);value=true;break;
    case 'deck': if(d.file.ext==='pptx'){value={format:'pptx',bytes:bytesTo64(await (await getMedia(d.file)).arrayBuffer())}}else if(d.file.ext==='pdf'){value={format:'pdf',count:(await pdf(d.file)).numPages}}else throw Error('A régi PPT fájlhoz társíts PDF-et vagy alakítsd át PPTX-re.');break;
    case 'page': value={bytes:await pdfPage(d.file,d.index)};break;
    case 'show': value=displaySlide(d.bytes);break;
    case 'stop': if(audience&&!audience.closed)audience.close();audience=null;value=true;break;
    default:throw Error('Ismeretlen mellékletművelet.');
  }return value}
  window.webBridge = function(type,data){
    data ||= {}; (async()=>{switch(type){
      case 'ready': await scan(true);break;
      case 'refresh': await scan();break;
      case 'choose': libraryDialog();break;
      case 'save': {const {root,parent,seq,...doc}=data;if(!validID(doc.doc)||!(parent==='start'||validID(parent)))throw Error('Érvénytelen írás.');const rev=uuid();await putAll({revisions:[{...doc,rev,parent,updated:new Date().toISOString()}]});send('saved',{doc:doc.doc,rev,seq});await scan();break}
      case 'spell': send('spell',{version:data.version,available:false,hits:[]});break;
      case 'openLink': {const u=new URL(data.url);if(!['http:','https:'].includes(u.protocol))throw Error('Érvénytelen hivatkozás.');window.open(u.href,'_blank','noopener,noreferrer');break}
      case 'media': try{const value=await media(data);window.mediaReply({ticket:data.ticket,value,error:''})}catch(err){window.mediaReply({ticket:data.ticket,error:err.message})}break;
      case 'print':case 'pdf':window.print();break;
      case 'word':download(new Blob([from64(data.docx)],{type:mimetype('docx')}),(data.title||'Irás').replace(/[<>:"/\\|?*]/g,'_')+'.docx');break;
      case 'fullscreen':break;
      case 'finish':break;
    }})().catch(err=>send('error',err.message||'Ismeretlen hiba.'));
  };
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')try{if(typeof flush==='function')flush()}catch{}});
})();
