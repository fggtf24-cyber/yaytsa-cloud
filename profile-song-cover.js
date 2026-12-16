const tagLimit = 15 * 1024 * 1024;
const ascii = (bytes, start, end) => String.fromCharCode(...bytes.subarray(start, end));
const syncSafe = (b, i) => {
  if (i + 4 > b.length || (b[i] | b[i+1] | b[i+2] | b[i+3]) & 128) return -1;
  return (b[i] << 21) | (b[i+1] << 14) | (b[i+2] << 7) | b[i+3];
};
const number = (b, i, count) => b.subarray(i,i+count).reduce((n,x)=>n*256+x,0);

function headerSize(bytes) {
  if (bytes.length < 10 || ascii(bytes,0,3) !== 'ID3' || ![2,3,4].includes(bytes[3])) return 0;
  const size=syncSafe(bytes,6);
  return size > 0 && size <= tagLimit ? size : 0;
}

function deUnsync(bytes) {
  let first = bytes.indexOf(255);
  while (first !== -1 && bytes[first+1] !== 0) first=bytes.indexOf(255,first+1);
  if (first === -1) return bytes;
  const result = new Uint8Array(bytes.length);
  result.set(bytes.subarray(0,first));
  let n=first;
  for(let i=first;i<bytes.length;i++) {
    result[n++]=bytes[i];
    if(bytes[i]===255 && bytes[i+1]===0)i++;
  }
  return result.subarray(0,n);
}

function pictureMime(bytes) {
  if(bytes[0]===255&&bytes[1]===216)return 'image/jpeg';
  if(bytes[0]===137&&ascii(bytes,1,4)==='PNG')return 'image/png';
  if(ascii(bytes,0,4)==='RIFF'&&ascii(bytes,8,12)==='WEBP')return 'image/webp';
  if(['GIF87a','GIF89a'].includes(ascii(bytes,0,6)))return 'image/gif';
  return '';
}

function parsePicture(frame, id) {
  const encoding=frame[0];
  if (frame.length<8 || encoding>3) return null;
  let declared, pos=1;
  if (id==='PIC') {
    declared=ascii(frame,pos,pos+3);
    pos+=3;
  } else {
    const zero=frame.subarray(pos,pos+65).indexOf(0);
    if(zero<0)return null;
    declared=ascii(frame,pos,pos+zero);pos+=zero+1;
  }
  if(declared.trim()==='-->' || pos>=frame.length) return null; // Never follow external artwork URLs.
  const kind=frame[pos++];
  const stride=encoding===1||encoding===2?2:1;
  let terminated=false;
  while(pos+stride<=frame.length) {
    const ended=frame[pos]===0&&(stride===1||frame[pos+1]===0);
    pos+=stride;
    if(ended){terminated=true;break;}
  }
  if(!terminated)return null;
  const bytes=frame.subarray(pos);
  const type=pictureMime(bytes);
  return type ? {kind,bytes,type} : null;
}

function scanFrames(body, version, tagFlags, legacySizes=false) {
  let at=0,best=null;
  if(tagFlags&64) {
    if(version===2||body.length<4)return null;
    const length=version===4?syncSafe(body,0):number(body,0,4);
    if(length<6)return null;
    at=length+(version===3?4:0);
  }
  const header=version===2?6:10;
  for(let count=0;count<8192 && at+header<=body.length && body[at];count++) {
    const id=ascii(body,at,at+(version===2?3:4));
    if(!/^[A-Z0-9]{3,4}$/.test(id))break;
    const size=version===2?number(body,at+3,3):version===4&&!legacySizes?syncSafe(body,at+4):number(body,at+4,4);
    const flags=version===2?0:body[at+9],start=at+header,next=start+size;
    if(size<=0||next>body.length)break;
    at=next;
    if(id!==(version===2?'PIC':'APIC'))continue;
    let frame=body.subarray(start,next),offset=0;
    if(version===3) {
      if(flags&192)continue; // Compressed or encrypted.
      if(flags&32)offset++;
    } else if(version===4) {
      if(flags&12)continue; // Compressed or encrypted.
      if((tagFlags&128)||(flags&2))frame=deUnsync(frame);
      if(flags&64)offset++;
      if(flags&1) {
        if(syncSafe(frame,offset)<0)continue;
        offset+=4;
      }
    }
    const pic=parsePicture(frame.subarray(offset),id);
    if(pic?.kind===3)return pic;
    if(pic && !best)best=pic;
  }
  return best;
}

export function mp3CoverFrame(bytes) {
  const declared=headerSize(bytes);
  if(!declared||declared+10>bytes.length)return null;
  const version=bytes[3],flags=bytes[5];
  let body=bytes.subarray(10,declared+10);
  if(version<4&&(flags&128))body=deUnsync(body);
  const normal=scanFrames(body,version,flags);
  const found=normal?.kind===3?normal:((version===4&&scanFrames(body,version,flags,true))||normal);
  return found?{bytes:found.bytes,type:found.type}:null;
}

export async function readSongCover(file) {
  const header=new Uint8Array(await file.slice(0,10).arrayBuffer());
  const size=headerSize(header);
  if(!size||size+10>file.size)return '';
  const extracted=mp3CoverFrame(new Uint8Array(await file.slice(0,size+10).arrayBuffer()));
  if(!extracted)return '';
  return normalizeSongCover(new Blob([extracted.bytes],{type:extracted.type}));
}

export async function readSongCoverImage(file) {
  if(!file?.size || file.size>tagLimit)return '';
  const type=pictureMime(new Uint8Array(await file.slice(0,12).arrayBuffer()));
  if(!['image/jpeg','image/png','image/webp'].includes(type))return '';
  return normalizeSongCover(file.slice(0,file.size,type));
}

async function normalizeSongCover(src) {
  let img, url='';
  try {
    try { if(globalThis.createImageBitmap) img=await createImageBitmap(src); } catch {}
    if(!img) {
      url=URL.createObjectURL(src);
      img=new Image();
      img.src=url; await img.decode();
    }
    if(!img.width||!img.height||img.width*img.height>25000000)return '';
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=96;
    const c=canvas.getContext('2d');
    if(!c)return '';
    const side=Math.min(img.width,img.height);
    c.fillStyle='#25262a';c.fillRect(0,0,96,96);
    c.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,96,96);
    for(const quality of [.84,.7,.5]) {
      const output=canvas.toDataURL('image/jpeg',quality);
      if(output.startsWith('data:image/jpeg;base64,')&&output.length<=18000)return output;
    }
    return '';
  } finally { img?.close?.(); if(url)URL.revokeObjectURL(url); }
}
