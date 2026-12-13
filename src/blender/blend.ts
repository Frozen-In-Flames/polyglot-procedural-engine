// @ts-nocheck
// Ported Oct-Dec 2026 from browser-mobile-3d-scene-editor (same author) into PPE.
// .blend file parser (clean-room, from the documented block/SDNA format).
// Coverage: file version, block inventory, Object names/types/transforms with
// data-block links, mesh geometry (positions, triangulated faces, UV layer)
// from both the modern CustomData attribute layers (Blender 3.5+/4.x:
// position, .corner_vert, poly_offset_indices, named UV layers) and the
// legacy MVert/MLoop/MPoly pointer arrays, armature bone chains, Material,
// Camera and Light names. Geometry is converted from Blender Z-up to editor
// Y-up coordinates (x, z, -y). It does NOT reconstruct modifiers, geometry
// nodes, shader nodes, shape keys, or packed textures. See README table.
const TYPE_SIZES={char:1,uchar:1,short:2,ushort:2,int:4,uint:4,long:8,ulong:8,
  int64_t:8,uint64_t:8,float:4,double:8,void:0};

export function parseBlend(bytes: Uint8Array): any{
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const magic=new TextDecoder().decode(bytes.subarray(0,7));
  if(magic!=='BLENDER')throw new Error('Not a .blend file (bad magic)');
  const ptrSize=bytes[7]===0x2D?8:4; // '-' = 64-bit, '_' = 32-bit
  const little=bytes[8]===0x76; // 'v' little-endian, 'V' big-endian
  const version=new TextDecoder().decode(bytes.subarray(9,12));
  const u32=o=>dv.getUint32(o,little),i32=o=>dv.getInt32(o,little);
  const blocks=[];let off=12;
  while(off+16<=bytes.length){
    const code=new TextDecoder().decode(bytes.subarray(off,off+4)).replace(/\0/g,'');
    const size=u32(off+4);
    const headerLen=16+ptrSize; // code,size,old-address(ptr),sdna-index,count
    const sdnaIndex=u32(off+8+ptrSize),count=u32(off+12+ptrSize);
    const oldAddress=ptrSize===8
      ? dv.getBigUint64(off+8,little).toString()
      : String(u32(off+8));
    blocks.push({code,size,sdnaIndex,count,oldAddress,dataOffset:off+headerLen});
    off+=headerLen+size;
    if(code==='ENDB')break;
  }
  // Parse SDNA from DNA1 block
  const dna=blocks.find(b=>b.code==='DNA1');
  if(!dna)throw new Error('.blend has no DNA1 block');
  let p=dna.dataOffset;
  const tag=()=>new TextDecoder().decode(bytes.subarray(p,p+4));
  if(tag()!=='SDNA')throw new Error('Malformed DNA1 block');
  p+=4;
  const readNames=()=>{ // expects NAME/TYPE tag, count, null-terminated strings, 4-align
    const t=tag();p+=4;const n=u32(p);p+=4;const names=[];
    for(let i=0;i<n;i++){let end=p;while(bytes[end]!==0)end++;
      names.push(new TextDecoder().decode(bytes.subarray(p,end)));p=end+1;}
    p=Math.ceil(p/4)*4;return {t,names};};
  const names=readNames().names;
  const types=readNames().names;
  if(tag()!=='TLEN')throw new Error('Malformed SDNA: expected TLEN');
  p+=4;const typeLens=types.map(()=>{const v=dv.getUint16(p,little);p+=2;return v;});
  p=Math.ceil(p/4)*4;
  if(tag()!=='STRC')throw new Error('Malformed SDNA: expected STRC');
  p+=4;const structCount=u32(p);p+=4;
  const structs=[];
  for(let i=0;i<structCount;i++){
    const typeIdx=dv.getUint16(p,little),fieldCount=dv.getUint16(p+2,little);p+=4;
    const fields=[];
    for(let f=0;f<fieldCount;f++){
      const ft=dv.getUint16(p,little),fn=dv.getUint16(p+2,little);p+=4;
      fields.push({type:types[ft],name:names[fn]});
    }
    structs.push({type:types[typeIdx],fields});
  }
  const fieldSize=(f)=>{
    if(f.name.startsWith('*')||f.name.includes('(*'))return ptrSize;
    let arr=1;const m=f.name.match(/\[(\d+)\](?:\[(\d+)\])?/);
    if(m)arr=+m[1]*(m[2]?+m[2]:1);
    const base=TYPE_SIZES[f.type]??typeLens[types.indexOf(f.type)]??ptrSize;
    return base*arr;};
  const fieldOffsets=(struct)=>{
    const map=new Map();let o=0;
    for(const f of struct.fields){map.set(f.name.replace(/\[.*\]/,'').replace(/^\*+/,'').replace(/^\(\*/,'').replace(/\)$/,''),{offset:o,field:f});o+=fieldSize(f);}
    return map;};
  const readString=(o,max)=>{let end=o;while(end<o+max&&bytes[end]!==0)end++;
    return new TextDecoder().decode(bytes.subarray(o,end));};
  // ID name offset derived from the file's own SDNA ID struct definition
  const idStruct=structs.find(s=>s.type==='ID');
  const idNameOffset=idStruct?fieldOffsets(idStruct).get('name')?.offset??ptrSize*2:ptrSize*2;
  const idName=(blockData)=>readString(blockData+idNameOffset,66).replace(/^[A-Z][A-Z]/,'');
  const byOld=new Map();
  for(const b of blocks)if(b.oldAddress!=='0')byOld.set(b.oldAddress,b);
  const readPtr=(o)=>ptrSize===8?dv.getBigUint64(o,little).toString():String(u32(o));
  const structByType=(t)=>structs.find(x=>x.type===t);
  const layersOf=(meshBase,meshFields,cdName)=>{
    const cdField=meshFields.get(cdName);if(!cdField)return [];
    const cdStruct=structByType('CustomData');if(!cdStruct)return [];
    const cdFields=fieldOffsets(cdStruct),cdBase=meshBase+cdField.offset;
    const layersField=cdFields.get('layers'),totField=cdFields.get('totlayer');
    if(!layersField||!totField)return [];
    const layersBlock=byOld.get(readPtr(cdBase+layersField.offset));
    const tot=i32(cdBase+totField.offset);
    if(!layersBlock||tot<=0)return [];
    const layerStruct=structByType('CustomDataLayer');
    const lf=fieldOffsets(layerStruct);
    const layerSize=typeLens[types.indexOf('CustomDataLayer')];
    const out=[];
    for(let i=0;i<tot;i++){
      const base=layersBlock.dataOffset+i*layerSize;
      const nameF=lf.get('name'),dataF=lf.get('data'),typeF=lf.get('type');
      out.push({name:nameF?readString(base+nameF.offset,68):'',
        type:typeF?i32(base+typeF.offset):-1,
        dataBlock:dataF?byOld.get(readPtr(base+dataF.offset)):null});
    }
    return out;
  };
  // Extract one mesh's geometry. Returns editor-space mesh arrays or null.
  const extractGeometry=(meshBase,meshFields,totvert,totpoly,totloop)=>{
    const toEditor=(x,y,z)=>[x,z,-y]; // Blender Z-up to editor Y-up
    let positions=null,cornerVert=null,uvData=null,offsets=null;
    const vLayers=layersOf(meshBase,meshFields,'vdata');
    const lLayers=layersOf(meshBase,meshFields,'ldata');
    const posLayer=vLayers.find(l=>l.name==='position'&&l.dataBlock);
    if(posLayer&&totvert>0){
      positions=new Float32Array(totvert*3);
      for(let i=0;i<totvert;i++){
        const o=posLayer.dataBlock.dataOffset+i*12;
        const e=toEditor(dv.getFloat32(o,little),dv.getFloat32(o+4,little),
          dv.getFloat32(o+8,little));
        positions.set(e,i*3);
      }
    }
    const cornerLayer=lLayers.find(l=>
      (l.name==='.corner_vert'||l.name==='.corner_verts')&&l.dataBlock);
    if(cornerLayer&&totloop>0){
      cornerVert=new Int32Array(totloop);
      for(let i=0;i<totloop;i++)
        cornerVert[i]=i32(cornerLayer.dataBlock.dataOffset+i*4);
    }
    const uvLayer=lLayers.find(l=>l.dataBlock&&l.name&&!l.name.startsWith('.')&&
      l.dataBlock.size>=totloop*8&&totloop>0);
    if(uvLayer){
      uvData=new Float32Array(totloop*2);
      for(let i=0;i<totloop;i++){
        uvData[i*2]=dv.getFloat32(uvLayer.dataBlock.dataOffset+i*8,little);
        uvData[i*2+1]=dv.getFloat32(uvLayer.dataBlock.dataOffset+i*8+4,little);
      }
    }
    const offField=meshFields.get('poly_offset_indices');
    if(offField){
      const ob=byOld.get(readPtr(meshBase+offField.offset));
      if(ob&&totpoly>0){
        offsets=new Int32Array(totpoly+1);
        for(let i=0;i<=totpoly;i++)offsets[i]=i32(ob.dataOffset+i*4);
      }
    }
    if(!positions){ // legacy pointer arrays (pre-attribute-storage files)
      const mvField=meshFields.get('mvert'),mpField=meshFields.get('mpoly'),
        mlField=meshFields.get('mloop');
      const mv=mvField?byOld.get(readPtr(meshBase+mvField.offset)):null;
      const mp=mpField?byOld.get(readPtr(meshBase+mpField.offset)):null;
      const ml=mlField?byOld.get(readPtr(meshBase+mlField.offset)):null;
      const mvertStruct=structByType('MVert'),mpolyStruct=structByType('MPoly'),
        mloopStruct=structByType('MLoop');
      if(mv&&mp&&ml&&mvertStruct&&mpolyStruct&&mloopStruct&&totvert>0){
        const vf=fieldOffsets(mvertStruct),pf=fieldOffsets(mpolyStruct),
          lf2=fieldOffsets(mloopStruct);
        const vSize=typeLens[types.indexOf('MVert')],
          pSize=typeLens[types.indexOf('MPoly')],
          lSize=typeLens[types.indexOf('MLoop')];
        positions=new Float32Array(totvert*3);
        const coF=vf.get('co');
        for(let i=0;i<totvert;i++){
          const o=mv.dataOffset+i*vSize+coF.offset;
          positions.set(toEditor(dv.getFloat32(o,little),
            dv.getFloat32(o+4,little),dv.getFloat32(o+8,little)),i*3);
        }
        cornerVert=new Int32Array(totloop);
        const vF=lf2.get('v');
        for(let i=0;i<totloop;i++)
          cornerVert[i]=i32(ml.dataOffset+i*lSize+vF.offset);
        offsets=new Int32Array(totpoly+1);
        const lsF=pf.get('loopstart'),tlF=pf.get('totloop');
        for(let i=0;i<totpoly;i++){
          offsets[i]=i32(mp.dataOffset+i*pSize+lsF.offset);
          if(i===totpoly-1)
            offsets[totpoly]=offsets[i]+i32(mp.dataOffset+i*pSize+tlF.offset);
        }
      }
    }
    if(!positions||!cornerVert||!offsets)return null;
    // Split vertices per corner so UV seams survive; triangulate polygon fans.
    // Winding flips under the axis conversion, so fan order reverses.
    const outPos=[],outUv=[],outIdx=[];
    for(let f=0;f<totpoly;f++){
      const start=offsets[f],end=offsets[f+1],n=end-start;
      if(n<3)continue;
      const cornerIds=[];
      for(let c=0;c<n;c++){
        const loop=start+c,vi=cornerVert[loop];
        if(vi<0||vi>=totvert)return null;
        cornerIds.push(outPos.length/3);
        outPos.push(positions[vi*3],positions[vi*3+1],positions[vi*3+2]);
        if(uvData)outUv.push(uvData[loop*2],uvData[loop*2+1]);
        else outUv.push(0,0);
      }
      for(let c=1;c<n-1;c++)
        outIdx.push(cornerIds[0],cornerIds[c+1],cornerIds[c]);
    }
    if(!outIdx.length)return null;
    const count=outPos.length/3,colors=new Float32Array(count*3).fill(0.85);
    return {positions:new Float32Array(outPos),colors,
      uvs:new Float32Array(outUv),indices:new Uint32Array(outIdx),
      sourceVertexCount:totvert,sourceFaceCount:totpoly,
      hasUVs:!!uvData};
  };
  // Euler XYZ (Z-up) to Euler XYZ (Y-up) by conjugating the rotation matrix
  // with the axis map C: (x,y,z) -> (x,z,-y). Identity stays identity.
  const convertRotation=([rx,ry,rz])=>{
    const cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),
      cz=Math.cos(rz),sz=Math.sin(rz);
    // R = Rz*Ry*Rx (row-major)
    const R=[
      [cz*cy,cz*sy*sx-sz*cx,cz*sy*cx+sz*sx],
      [sz*cy,sz*sy*sx+cz*cx,sz*sy*cx-cz*sx],
      [-sy,cy*sx,cy*cx]];
    // E = C*R*C^-1 with C rows picking (x, z, -y)
    const perm=[0,2,1],sign=[1,1,-1];
    const E=perm.map((pi,i)=>perm.map((pj,j)=>sign[i]*sign[j]*R[pi][pj]));
    const ey=Math.asin(Math.max(-1,Math.min(1,-E[2][0])));
    const ex=Math.atan2(E[2][1],E[2][2]),ez=Math.atan2(E[1][0],E[0][0]);
    return [ex,ey,ez];
  };
  const result={version,ptrSize,littleEndian:little,blocks:blocks.length,
    blockCodes:{},objects:[],meshes:[],materials:[],cameras:[],lights:[],
    armatures:[]};
  for(const b of blocks)result.blockCodes[b.code]=(result.blockCodes[b.code]||0)+1;
  const OBJECT_TYPES={0:'empty',1:'mesh',2:'curve',3:'surface',4:'meta',5:'font',
    6:'armature',7:'lattice',10:'light',11:'camera',12:'speaker',13:'lightprobe',14:'gpencil'};
  for(const b of blocks){
    const struct=structs[b.sdnaIndex];if(!struct)continue;
    const fields=fieldOffsets(struct);
    const structSize=typeLens[types.indexOf(struct.type)]||0;
    for(let i=0;i<b.count;i++){
      const base=b.dataOffset+i*structSize;
      if(struct.type==='Object'){
        const get=(name)=>fields.get(name);
        const f32arr=(name,n)=>{const f=get(name);if(!f)return null;
          return Array.from({length:n},(_,k)=>dv.getFloat32(base+f.offset+k*4,little));};
        const typeField=get('type');
        const loc=f32arr('loc',3),rot=f32arr('rot',3);
        const dataField=get('data');
        const dataBlock=dataField?byOld.get(readPtr(base+dataField.offset)):null;
        result.objects.push({name:idName(base),
          type:typeField?OBJECT_TYPES[dv.getInt16(base+typeField.offset,little)]||'unknown':'unknown',
          location:loc,rotation:rot,
          scale:f32arr('scale',3)||f32arr('size',3),
          // editor-space (Y-up) equivalents of the Blender transform
          editorLocation:loc?[loc[0],loc[2],-loc[1]]:null,
          editorRotation:rot?convertRotation(rot):null,
          editorScale:(()=>{const sc=f32arr('scale',3)||f32arr('size',3);
            return sc?[sc[0],sc[2],sc[1]]:null;})(),
          dataName:dataBlock?idName(dataBlock.dataOffset):null,
          dataCode:dataBlock?dataBlock.code:null});
      }else if(struct.type==='Mesh'){
        const countField=['totvert','verts_num'].map(n=>fields.get(n)).find(Boolean);
        const faceField=['totface','totpoly','faces_num'].map(n=>fields.get(n)).find(Boolean);
        const totvert=countField?i32(base+countField.offset):0;
        const totpoly=fields.get('totpoly')?i32(base+fields.get('totpoly').offset):0;
        const totloop=fields.get('totloop')?i32(base+fields.get('totloop').offset):0;
        let geometry=null;
        try{geometry=extractGeometry(base,fields,totvert,totpoly,totloop);}
        catch(e){geometry=null;}
        result.meshes.push({name:idName(base),
          vertexCount:totvert||null,
          faceCount:totpoly||(faceField?i32(base+faceField.offset):null),
          loopCount:totloop||null,
          countFieldUsed:countField?countField.field.name:null,
          geometry});
      }else if(struct.type==='bArmature'){
        const bones=[];
        const bonebaseF=fields.get('bonebase');
        const boneStruct=structByType('Bone');
        if(bonebaseF&&boneStruct){
          const bf=fieldOffsets(boneStruct);
          const boneSize=typeLens[types.indexOf('Bone')];
          let cur=byOld.get(readPtr(base+bonebaseF.offset));
          let guard=0;
          const seen=new Set();
          const readBones=(block)=>{
            while(block&&guard++<512&&!seen.has(block.oldAddress)){
              seen.add(block.oldAddress);
              const bb=block.dataOffset;
              const nameF=bf.get('name'),headF=bf.get('arm_head')||bf.get('head'),
                tailF=bf.get('arm_tail')||bf.get('tail'),
                parentF=bf.get('parent'),nextF=bf.get('next'),
                childF=bf.get('childbase');
              const f3=(f)=>f?[0,1,2].map(k=>
                dv.getFloat32(bb+f.offset+k*4,little)):null;
              const head=f3(headF),tail=f3(tailF);
              const conv=(v)=>v?[v[0],v[2],-v[1]]:null;
              bones.push({name:nameF?readString(bb+nameF.offset,64):'Bone',
                head:conv(head),tail:conv(tail),
                parentAddress:parentF?readPtr(bb+parentF.offset):'0',
                address:block.oldAddress});
              if(childF){
                const child=byOld.get(readPtr(bb+childF.offset));
                if(child)readBones(child);
              }
              block=nextF?byOld.get(readPtr(bb+nextF.offset)):null;
            }
          };
          readBones(cur);
          const byAddr=new Map(bones.map(b=>[b.address,b.name]));
          for(const b of bones){b.parent=byAddr.get(b.parentAddress)||null;
            delete b.parentAddress;delete b.address;}
        }
        result.armatures.push({name:idName(base),bones});
      }else if(struct.type==='Material')result.materials.push({name:idName(base)});
      else if(struct.type==='Camera')result.cameras.push({name:idName(base)});
      else if(struct.type==='Lamp'||struct.type==='Light')result.lights.push({name:idName(base)});
    }
  }
  return result;
}
