const tagLimit = 2 * 1024 * 1024;
const ascii = (bytes, start, end) => String.fromCharCode(...bytes.subarray(start, end));
const syncSafe = (b, i) => (b[i] << 21) | (b[i+1] << 14) | (b[i+2] << 7) | b[i+3];
const number = (b, i, count) => b.subarray(i,i+count).reduce((n,x)=>n*256+x,0);
const isImage = (type,b) => (/^image\/(?:jpeg|jpg)$/.test(type) && b[0]===255 && b[1]===216)
  || (type==='image/png' && b[0]===137 && ascii(b,1,4)==='PNG');

export function mp3CoverFrame(bytes) {
  if (bytes.length < 10 || ascii(bytes,0,3) !== 'ID3' || ![2,3,4].includes(bytes[3]) || (bytes[5] & 128)) return null;
  const version=bytes[3], declared=syncSafe(bytes,6), end=10+declared;
  if (declared<=0 || declared>tagLimit || end>bytes.length) return null;
  let at=10, best=null;
  if (bytes[5] & 64) {
    if (version===2 || at+4>end) return null;
    const length=version===4?syncSafe(bytes,at):number(bytes,at,4);
    if(length<4) return null;
    at+=length+(version===3?4:0);
  }
  const header=version===2?6:10;
  while (at+header<=end && bytes[at]) {
    const id=ascii(bytes,at,at+(version===2?3:4));
    const size=version===2?number(bytes,at+3,3):version===4?syncSafe(bytes,at+4):number(bytes,at+4,4);
    const flags=version===2?0:bytes[at+9];
    const start=at+header, next=start+size;
    if (!size || next>end) break;
    at=next;
    if (flags || !['APIC','PIC'].includes(id) || size<8) continue;
    const encoding=bytes[start];
    if(encoding>3)continue;
    let type, pos=start+1;
    if (id==='PIC') {
      type=ascii(bytes,pos,pos+3)==='JPG'?'image/jpeg':ascii(bytes,pos,pos+3)==='PNG'?'image/png':'';
      pos+=3;
    } else {
      const offset=bytes.subarray(pos,Math.min(next,pos+33)).indexOf(0);
      if(offset<0) continue;
      type=ascii(bytes,pos,pos+offset).toLowerCase(); pos+=offset+1;
    }
    const kind=bytes[pos++];
    const stride=encoding===1||encoding===2?2:1;
    while(pos+stride<=next) {
      const ended=bytes[pos]===0&&(stride===1||bytes[pos+1]===0);
      pos+=stride;
      if(ended)break;
    }
    const image=bytes.subarray(pos,next);
    if (!isImage(type,image)) continue;
    const found={bytes:image,type:type==='image/jpg'?'image/jpeg':type};
    if(kind===3)return found; // Front cover beats other embedded artwork.
    best??=found;
  }
  return best;
}

export async function readSongCover(file) {
  const extracted=mp3CoverFrame(new Uint8Array(await file.slice(0,tagLimit+10).arrayBuffer()));
  if(!extracted)return '';
  const src=new Blob([extracted.bytes],{type:extracted.type});
  let img, url='';
  try {
    try { if(globalThis.createImageBitmap) img=await createImageBitmap(src); } catch {}
    if(!img) {
      url=URL.createObjectURL(src);
      img=new Image();
      img.src=url; await img.decode();
    }
    if(!img.width||!img.height||img.width*img.height>16000000)return '';
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=96;
    const c=canvas.getContext('2d');
    const side=Math.min(img.width,img.height);
    c.fillStyle='#25262a';c.fillRect(0,0,96,96);
    c.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,96,96);
    for(const quality of [.84,.7,.5]) {
      const output=canvas.toDataURL('image/jpeg',quality);
      if(output.length<=18000)return output;
    }
    return '';
  } finally { img?.close?.(); if(url)URL.revokeObjectURL(url); }
}
