require('../icloud-folder.js');
const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');
const {makeSync,LIBRARY}=globalThis.IrasmuhelyFolderSync;
const notFound=()=>Object.assign(Error('missing'),{name:'NotFoundError'});
let clock=0;
class FileHandle{
 constructor(name,data=''){this.name=name;this.kind='file';this.writeRaw(data)}
 writeRaw(data){this.blob=data instanceof Blob?data:new Blob([data]);this.time=++clock;}
 async getFile(){return Object.assign(this.blob,{lastModified:this.time});}
 async createWritable(){let data;return {write:async d=>{data=d},close:async()=>this.writeRaw(data),abort:async()=>{}}}
}
class Directory {
 constructor(name){this.name=name;this.kind='directory';this.children=new Map()}
 addFile(name,contents){const handle=new FileHandle(name,contents);this.children.set(name,handle);return handle}
 async *entries(){yield* this.children.entries()}
 async getFileHandle(name,{create=false}={}){if(!this.children.has(name)){if(!create)throw notFound();this.addFile(name,'')}return this.children.get(name)}
 async getDirectoryHandle(name,{create=false}={}){if(!this.children.has(name)){if(!create)throw notFound();this.children.set(name,new Directory(name))}return this.children.get(name)}
}
class Store{constructor(revisions=[],media=[]){this.db={revisions:new Map(revisions.map(d=>[d.rev,d])),media:new Map(media.map(d=>[d.key,d]))};this.writes=0}async getAll(n){return [...this.db[n].values()]}async putAll(entries){for(const [n,list] of Object.entries(entries))for(const d of list){const key=n==='revisions'?d.rev:d.key;assert(!this.db[n].has(key),'sync must not overwrite IDB item');this.db[n].set(key,d);this.writes++}}}
const opts={validRecord:d=>d&&typeof d.doc==='string'&&typeof d.rev==='string'&&typeof d.body==='string'&&Array.isArray(d.dates)&&typeof d.updated==='string'&&typeof d.title==='string'&&typeof d.group==='string',extensions:['pdf','png','pptx'],mimetype:e=>e==='png'?'image/png':'application/octet-stream'};
const record=(doc=randomUUID(),parent='start',body='sample')=>({doc,parent,rev:randomUUID(),title:'Próba',body,group:'',dates:[],updated:new Date().toISOString()});
const name=d=>`${d.doc}_${d.parent}_${d.rev}.json`;const serial=d=>JSON.stringify(Object.fromEntries(Object.entries(d).filter(([k])=>k!=='parent')));
(async()=>{
 const dir=new Directory(LIBRARY), mediaDir=await dir.getDirectoryHandle('Mellekletek',{create:true});
 const native=record(),local=record(),remoteMedia={key:randomUUID()+'.png',blob:new Blob(['original'])},localMedia={key:randomUUID()+'.pdf',blob:new Blob(['local attachment'])};
 dir.addFile(name(native),serial(native));mediaDir.addFile(remoteMedia.key,remoteMedia.blob);
 const store=new Store([local],[localMedia]);const engine=makeSync(opts);
 const result=await engine.run(dir,store);assert.deepEqual(result,{imported:1,media:1,uploaded:2,waiting:0});assert.equal(store.db.revisions.size,2);assert.equal(await (await mediaDir.getFileHandle(localMedia.key)).blob.text(),'local attachment');assert.deepEqual(JSON.parse(await (await dir.getFileHandle(name(local))).blob.text()),JSON.parse(serial(local)));
 assert.deepEqual(await engine.run(dir,store),{imported:0,media:0,uploaded:0,waiting:0});
 // Branch edits from same native parent do not overwrite each other.
 const macEdit=record(native.doc,native.rev,'Mac edit'),webEdit=record(native.doc,native.rev,'Web edit');dir.addFile(name(macEdit),serial(macEdit));store.db.revisions.set(webEdit.rev,webEdit);assert.deepEqual(await engine.run(dir,store),{imported:1,media:0,uploaded:1,waiting:0});
 assert(store.db.revisions.has(macEdit.rev)&&store.db.revisions.has(webEdit.rev));assert(dir.children.has(name(macEdit))&&dir.children.has(name(webEdit)));
 // Placeholder has priority: do not create any outbound file until cloud data available.
 const placeholder=record();dir.addFile('.'+name(placeholder)+'.icloud','');const queued=record();store.db.revisions.set(queued.rev,queued);const wait=await engine.run(dir,store);assert.equal(wait.waiting,1);assert.equal(wait.uploaded,0);assert(!dir.children.has(name(queued)));dir.children.delete('.'+name(placeholder)+'.icloud');dir.addFile(name(placeholder),serial(placeholder));assert.equal((await engine.run(dir,store)).uploaded,1);
 // A modified existing immutable revision halts without overwriting either side.
 const conflict=dir.children.get(name(native));conflict.writeRaw(serial({...native,body:'different'}));const count=dir.children.size, writes=store.writes;
 await assert.rejects(engine.run(dir,store),/Eltérő tartalom/);assert.equal(dir.children.size,count);assert.equal(store.writes,writes);assert.equal(JSON.parse(await conflict.blob.text()).body,'different');conflict.writeRaw(serial(native));
 // Attachment conflict even if same size; cache validates changed snapshots.
 mediaDir.children.get(remoteMedia.key).writeRaw('altered!');await assert.rejects(engine.run(dir,store),/Eltérő tartalmú melléklet/);assert.equal(await store.db.media.get(remoteMedia.key).blob.text(),'original');mediaDir.children.get(remoteMedia.key).writeRaw(remoteMedia.blob);
 // Malformed planned revision / wrong directory / non-matching files untouched.
 const bogus=record();dir.addFile(name(bogus),'not json');await assert.rejects(engine.run(dir,store),/Hibás/);dir.children.delete(name(bogus));
 const ignored=dir.addFile('_web_meta.json','{"private":true}');await engine.run(dir,store);assert.equal(await ignored.blob.text(),'{"private":true}');await assert.rejects(engine.run(new Directory('Other'),store),/mappát válaszd/);
 console.log('PASS: bidirectional merge, media, idempotency, concurrent branches, placeholders, immutable-record conflicts, media conflicts, invalid JSON, wrong folder, non-library files untouched.');
})().catch(e=>{console.error(e);process.exit(1)});
