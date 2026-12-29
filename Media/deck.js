// Offline preview of ordinary Open XML slides. The full-fidelity alternative is a companion PDF.
async function readDeck(base64) {
  const zip = await JSZip.loadAsync(base64, {base64:true});
  const ns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const parser = new DOMParser(), docs = new Map();
  const child = (node, name) => Array.from(node?.children || []).find(n=>n.localName===name);
  const all = (node, name) => Array.from(node?.getElementsByTagNameNS('*',name) || []);
  async function xml(path) {
    if(!docs.has(path)){
      const entry=zip.file(path);
      docs.set(path,entry?parser.parseFromString(await entry.async('string'),'text/xml'):null);
    }
    return docs.get(path);
  }
  function resolve(path,target){
    const parts=target.startsWith('/')?[]:path.split('/').slice(0,-1);
    for(const part of target.split('/')){if(part==='..')parts.pop();else if(part&&part!=='.')parts.push(part)}
    return parts.join('/');
  }
  async function rels(path){
    const parts=path.split('/'),file=parts.pop();const result=new Map();
    for(const r of all(await xml([...parts,'_rels',file+'.rels'].join('/')),'Relationship')){
      if(r.getAttribute('TargetMode')!=='External')result.set(r.getAttribute('Id'),{type:r.getAttribute('Type').split('/').pop(),path:resolve(path,r.getAttribute('Target'))});
    }
    return result;
  }
  const pres='ppt/presentation.xml',doc=await xml(pres),links=await rels(pres);
  const size=all(doc,'sldSz')[0],w=Number(size?.getAttribute('cx'))||12192000,h=Number(size?.getAttribute('cy'))||6858000;
  const paths=all(doc,'sldId').map(n=>links.get(n.getAttributeNS(ns,'id'))?.path).filter(Boolean);
  if(!paths.length)throw Error('A bemutatóban nincs olvasható dia.');
  async function render(index){
    const path=paths[index],slide=await xml(path),r=await rels(path);
    const layoutPath=[...r.values()].find(v=>v.type==='slideLayout')?.path;
    const layout=layoutPath?await xml(layoutPath):null;
    const layoutLinks=layoutPath?await rels(layoutPath):new Map();
    const masterPath=[...layoutLinks.values()].find(v=>v.type==='slideMaster')?.path;
    const master=masterPath?await xml(masterPath):null;
    const masterLinks=masterPath?await rels(masterPath):new Map();
    const themePath=[...masterLinks.values()].find(v=>v.type==='theme')?.path;
    const theme=themePath?await xml(themePath):null;
    const palette={tx1:'#202020',bg1:'#ffffff',dk1:'#000000',lt1:'#ffffff'};
    for(const el of all(theme,'clrScheme')[0]?.children||[]){
      const value=el.firstElementChild;palette[el.localName]='#'+(value?.getAttribute('lastClr')||value?.getAttribute('val')||'000000');
    }
    const map=all(master,'clrMap')[0];if(map)for(const attr of map.attributes)if(palette[attr.value])palette[attr.name]=palette[attr.value];
    function color(fill,fallback){
      let n=fill?.firstElementChild;if(!n)return fallback;
      if(n.localName==='srgbClr')return '#'+n.getAttribute('val');
      return palette[n.getAttribute('val')]||fallback;
    }
    const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=Math.round(1600*h/w);
    const c=canvas.getContext('2d'),unit=canvas.width/w,point=12700*unit;
    const background=[slide,layout,master].map(d=>all(d,'bgPr')[0]).find(Boolean);
    c.fillStyle=color(child(background,'solidFill'),'white');c.fillRect(0,0,canvas.width,canvas.height);
    const number=(n,a,f=0)=>n?.hasAttribute(a)?Number(n.getAttribute(a)):f;
    function placeholder(node){return all(node,'ph')[0]}
    function inherited(shape,base){
      const ph=placeholder(shape);if(!ph)return null;
      return all(base,'sp').find(s=>{const p=placeholder(s);if(!p)return false;return (ph.hasAttribute('idx')&&ph.getAttribute('idx')===p.getAttribute('idx'))||(!ph.hasAttribute('idx')&&(p.getAttribute('type')||'body')===(ph.getAttribute('type')||'body'))});
    }
    async function drawTree(tree,relationships,level){
      for(const sh of tree?.children||[]){
        const type=sh.localName;
        if(!['sp','pic','grpSp','graphicFrame'].includes(type))continue;
        if(level!=='slide'&&placeholder(sh))continue;
        const fallback=inherited(sh,layout),masterShape=inherited(fallback||sh,master);
        const transform=s=>child(child(s,'spPr')||child(s,'grpSpPr'),'xfrm')||child(s,'xfrm');
        let t=transform(sh)||transform(fallback)||transform(masterShape);
        if(!t)continue;
        const off=child(t,'off'),ext=child(t,'ext'),x=number(off,'x')*unit,y=number(off,'y')*unit,width=number(ext,'cx')*unit,height=number(ext,'cy')*unit;
        if(width<=0||height<=0)continue;
        c.save();
        try{
          c.translate(x+width/2,y+height/2);c.rotate(number(t,'rot')/60000*Math.PI/180);c.scale(number(t,'flipH')?-1:1,number(t,'flipV')?-1:1);c.translate(-width/2,-height/2);
          if(type==='grpSp'){
            const co=child(t,'chOff'),ce=child(t,'chExt');
            c.scale(width/(number(ce,'cx',width/unit)*unit||1),height/(number(ce,'cy',height/unit)*unit||1));c.translate(-number(co,'x')*unit,-number(co,'y')*unit);
            await drawTree(sh,relationships,level);continue;
          }
          if(type==='pic'){
            const blip=all(sh,'blip')[0],file=zip.file(relationships.get(blip?.getAttributeNS(ns,'embed'))?.path||'');
            if(file){
              const blob=new Blob([await file.async('uint8array')],{type:'image/'+(file.name.split('.').pop().replace(/jpe?g/i,'jpeg').replace(/^svg$/i,'svg+xml'))}),u=URL.createObjectURL(blob);
              try{const img=new Image();img.src=u;await img.decode();const crop=all(sh,'srcRect')[0],l=number(crop,'l')/100000,top=number(crop,'t')/100000,rr=number(crop,'r')/100000,bb=number(crop,'b')/100000;c.drawImage(img,img.width*l,img.height*top,img.width*(1-l-rr),img.height*(1-top-bb),0,0,width,height)}finally{URL.revokeObjectURL(u)}
            }
            continue;
          }
          const props=child(sh,'spPr'),fill=color(child(props,'solidFill'),null),stroke=color(child(child(props,'ln'),'solidFill'),null);
          if(fill||stroke){c.beginPath();if(child(props,'prstGeom')?.getAttribute('prst')==='ellipse')c.ellipse(width/2,height/2,width/2,height/2,0,0,2*Math.PI);else c.rect(0,0,width,height);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=number(child(props,'ln'),'w',12700)*unit;c.stroke()}}
          const body=child(sh,'txBody');if(!body)continue;
          const bp=child(body,'bodyPr'),left=number(bp,'lIns',91440)*unit,top=number(bp,'tIns',45720)*unit,available=width-left-number(bp,'rIns',91440)*unit;
          const paragraphs=Array.from(body.children).filter(p=>p.localName==='p');let lines=[];
          for(const p of paragraphs){
            const pp=child(p,'pPr'),style=child(pp,'defRPr'),align=pp?.getAttribute('algn')||'l';let row=[],used=0,largest=0;
            const title=['title','ctrTitle'].includes(placeholder(sh)?.getAttribute('type'));
            const defaultSize=title?40:24;
            const push=()=>{lines.push({row,used,align,height:largest||defaultSize*point});row=[];used=0;largest=0};
            for(const r of p.children){
              if(r.localName==='br'){push();continue}
              const text=child(r,'t')?.textContent;if(!text)continue;
              const rp=child(r,'rPr'),sz=number(rp,'sz',number(style,'sz',defaultSize*100))/100*point;
              const font=(number(rp,'i')?'italic ':'')+(number(rp,'b')?'bold ':'')+sz+'px "'+(child(rp,'latin')?.getAttribute('typeface')||'Arial').replace(/["\\]/g,'')+'",sans-serif';
              c.font=font;
              for(const word of text.match(/\S+|\s+/g)||[]){
                const len=c.measureText(word).width;if(used&&used+len>available&&word.trim())push();
                row.push({word,len,font,color:color(child(rp,'solidFill'),color(child(style,'solidFill'),palette.tx1))});used+=len;largest=Math.max(largest,sz);
              }
            }
            push();
          }
          const total=lines.reduce((s,l)=>s+l.height*1.17,0),anchor=bp?.getAttribute('anchor');
          let yy=anchor==='ctr'?(height-total)/2:anchor==='b'?height-total-top:top;
          c.textBaseline='top';
          for(const line of lines){let xx=line.align==='ctr'?(width-line.used)/2:line.align==='r'?width-left-line.used:left;for(const run of line.row){c.font=run.font;c.fillStyle=run.color;c.fillText(run.word,xx,yy);xx+=run.len}yy+=line.height*1.17}
        } finally{c.restore()}
      }
    }
    if(slide?.documentElement.getAttribute('showMasterSp')!=='0'){await drawTree(all(master,'spTree')[0],masterLinks,'master');await drawTree(all(layout,'spTree')[0],layoutLinks,'layout')}
    await drawTree(all(slide,'spTree')[0],r,'slide');
    return canvas.toDataURL('image/png').split(',')[1];
  }
  return {count:paths.length,render};
}
