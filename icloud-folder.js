/* Explicitly authorized local directory synchronization. No network calls. */
(function (global) {
  'use strict';
  const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const LIBRARY = 'Irasmuhely-adatok-v1';
  const parts = name => {
    const m = /^([0-9a-f-]+)_(start|[0-9a-f-]+)_([0-9a-f-]+)\.json$/i.exec(name);
    return m && ID.test(m[1]) && (m[2] === 'start' || ID.test(m[2])) && ID.test(m[3]) ? {doc:m[1],parent:m[2],rev:m[3]} : null;
  };
  const recordName = d => `${d.doc}_${d.parent}_${d.rev}.json`;
  const canonical = x => x === null || typeof x !== 'object' ? JSON.stringify(x) : Array.isArray(x) ? '['+x.map(canonical).join(',')+']' : '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
  const sameRecord = (a,b) => canonical(a) === canonical(b);
  const missing = e => e?.name === 'NotFoundError';
  async function entries(dir) { const result = new Map(); for await (const [name, handle] of dir.entries()) result.set(name,handle); return result; }
  function unwrapPlaceholder(name) {return name.startsWith('.') && name.endsWith('.icloud') ? name.slice(1,-7) : null;}
  async function existingFile(dir,name) {try{return await dir.getFileHandle(name)}catch(e){if(missing(e))return null;throw e;}}
  async function newFile(dir,name,contents) {
    // Never open an existing file for writing; every revision is immutable.
    if(await existingFile(dir,name)) return false;
    if(await existingFile(dir,'.'+name+'.icloud')) return false;
    const handle=await dir.getFileHandle(name,{create:true});
    const file=await handle.getFile();
    if(file.size!==0) return false;
    const writer=await handle.createWritable();
    try{await writer.write(contents);await writer.close();return true} catch(e){try{await writer.abort()}catch{}throw e;}
  }
  async function equalBlobs(a,b) {
    if(a.size!==b.size)return false;
    // Compare in bounded chunks rather than loading large attachments into memory.
    const CHUNK=1024*1024;
    for(let i=0;i<a.size;i+=CHUNK){const [x,y]=await Promise.all([a.slice(i,i+CHUNK).arrayBuffer(),b.slice(i,i+CHUNK).arrayBuffer()]);const aa=new Uint8Array(x),bb=new Uint8Array(y);for(let j=0;j<aa.length;j++)if(aa[j]!==bb[j])return false;}
    return true;
  }
  function makeSync({validRecord,extensions,mimetype}) {
    // Cache only successfully checked file snapshots; clear when directory changes.
    const checkedRecords=new Map(),checkedMedia=new Map();
    const isMedia=name=>{const m=/^([0-9a-f-]+)\.([a-z0-9]+)$/i.exec(name);return m&&ID.test(m[1])&&extensions.includes(m[2]);};
    return {
      async run(dir,store) {
        if(dir.name!==LIBRARY)throw Error('Az Irasmuhely-adatok-v1 mappát válaszd ki.');
        const localRecords=await store.getAll('revisions'),localMedia=await store.getAll('media');
        const byRev=new Map(localRecords.map(d=>[d.rev,d])),byMedia=new Map(localMedia.map(m=>[m.key,m]));
        const directory=await entries(dir),remoteRecords=new Set(),remoteMedia=new Set();
        const additions={revisions:[],media:[]};let waiting=0,uploaded=0;
        let mediaDir=null;
        if(directory.has('Mellekletek')){mediaDir=directory.get('Mellekletek');if(mediaDir.kind!=='directory')throw Error('A Mellekletek nem mappa.');}
        // Preflight parse every new/changed revision and detect conflicting immutable IDs before writing.
        for(const [name,handle] of directory){
          const placeholder=unwrapPlaceholder(name);
          if(placeholder&&parts(placeholder)){remoteRecords.add(placeholder);waiting++;continue;}
          const p=parts(name);if(!p)continue;
          if(handle.kind!=='file')throw Error('Az egyik írásfájl nem olvasható.');
          remoteRecords.add(name);
          let file;try{file=await handle.getFile()}catch(e){if(missing(e)||e?.name==='NotReadableError'){waiting++;continue;}throw e;}
          const stamp=file.lastModified+':'+file.size;
          let item;const cached=checkedRecords.get(name);
          if(cached?.stamp===stamp)item=cached.item;
          else{let d;try{d=JSON.parse(await file.text())}catch{throw Error('Hibás vagy még nem letöltött írásfájl. Ellenőrizd a kiválasztott mappát a Finderben.');}
            if(!validRecord(d)||d.doc!==p.doc||d.rev!==p.rev||('parent' in d&&d.parent!==p.parent))throw Error('Egy írásfájl azonosítója vagy formátuma érvénytelen.');
            item={...d,parent:p.parent};checkedRecords.set(name,{stamp,item});
          }
          const known=byRev.get(item.rev);
          if(known&&!sameRecord(known,item))throw Error('Eltérő tartalom ugyanazzal az írásváltozat-azonosítóval. A szinkronizálás leállt; egyik fájlt sem írtuk felül.');
          if(!known){byRev.set(item.rev,item);additions.revisions.push(item);}
        }
        if(mediaDir){
          for(const [name,handle] of await entries(mediaDir)){
            const placeholder=unwrapPlaceholder(name);
            if(placeholder&&isMedia(placeholder)){remoteMedia.add(placeholder);waiting++;continue;}
            if(!isMedia(name))continue;
            if(handle.kind!=='file')throw Error('Az egyik mellékletfájl nem olvasható.');
            remoteMedia.add(name);
            let file;try{file=await handle.getFile()}catch(e){if(missing(e)||e?.name==='NotReadableError'){waiting++;continue;}throw e;}
            const ext=name.split('.').pop(),known=byMedia.get(name),stamp=file.lastModified+':'+file.size;
            if(known){if(checkedMedia.get(name)!==stamp){if(!await equalBlobs(known.blob,file))throw Error('Eltérő tartalmú melléklet azonos fájlnévvel. Nem történt felülírás.');checkedMedia.set(name,stamp);}}
            else{const blob=new Blob([file],{type:mimetype(ext)});additions.media.push({key:name,blob});checkedMedia.set(name,stamp);}
          }
        }
        // Validate local snapshot too; no external write with a malformed path.
        for(const d of localRecords){if(!validRecord(d)||!parts(recordName(d)))throw Error('Érvénytelen helyi írásváltozat.');}
        for(const m of localMedia){if(!isMedia(m.key)||!(m.blob instanceof Blob))throw Error('Érvénytelen helyi melléklet.');}
        if(additions.revisions.length||additions.media.length)await store.putAll(additions);
        // Defer all outward writes while iCloud placeholders are present, never infer deletion.
        if(!waiting){
          const mediaMissing=localMedia.filter(m=>!remoteMedia.has(m.key));
          if(mediaMissing.length&&!mediaDir)mediaDir=await dir.getDirectoryHandle('Mellekletek',{create:true});
          for(const m of mediaMissing){if(await newFile(mediaDir,m.key,m.blob))uploaded++;}
          for(const d of localRecords){const {parent,...record}=d;const name=recordName(d);if(!remoteRecords.has(name)&&await newFile(dir,name,JSON.stringify(record)))uploaded++;}
        }
        return {imported:additions.revisions.length,media:additions.media.length,uploaded,waiting};
      }
    };
  }
  global.IrasmuhelyFolderSync={makeSync, LIBRARY};
})(typeof window==='undefined'?globalThis:window);
