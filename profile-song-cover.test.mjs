import test from 'node:test';
import assert from 'node:assert/strict';
import {mp3CoverFrame} from './profile-song-cover.js';
const safe = n => [n>>21&127,n>>14&127,n>>7&127,n&127];
const bytes=s=>Buffer.from(s);
function make(type,image,encoding=0,kind=3,version=3) {
  const b=Buffer.from([encoding,...bytes(type),0,kind,...(encoding===1?[255,254,0,0]:[0]),...image]);
  const size=version===4?safe(b.length):[0,0,b.length>>8,b.length&255];
  return Buffer.from([...bytes('APIC'),...size,0,0,...b]);
}
function tag(version,...frames) {
  const b=Buffer.concat(frames);
  return Buffer.concat([Buffer.from([...bytes('ID3'),version,0,0,...safe(b.length)]),b]);
}
test('chooses embedded front artwork from MP3 v2.3 and handles UTF-16',()=>{
 const first=make('image/jpeg',[255,216,1,2],0,4);
 const front=make('image/png',[137,80,78,71,1],1);
 const result=mp3CoverFrame(tag(3,first,front));
 assert.equal(result.type,'image/png');
 assert.deepEqual([...result.bytes],[137,80,78,71,1]);
});
test('parses v2.4 and ignores external or malformed image frames',()=>{
 assert.equal(mp3CoverFrame(tag(4,make('image/jpeg',[255,216,8],0,3,4)))?.type,'image/jpeg');
 assert.equal(mp3CoverFrame(tag(3,make('-->',[255,216,3]))),null);
 assert.equal(mp3CoverFrame(tag(3,make('image/jpeg',[1,2,3]))),null);
 assert.equal(mp3CoverFrame(tag(3,make('image/png',[137,80,78,71,1])).subarray(0,20)),null);
});

const unsync = src => Buffer.from([...src].flatMap((b,i) => b===255&&(src[i+1]===0||src[i+1]>=224)?[255,0]:[b]));
test('restores FF E0 and FF 00 inside a globally unsynchronised v2.3 tag',()=>{
  const jpg=[255,216,255,224,33,255,0,9,255,217];
  const transformed=unsync(make('image/jpeg',jpg));
  const result=mp3CoverFrame(Buffer.from([...bytes('ID3'),3,0,128,...safe(transformed.length),...transformed]));
  assert.deepEqual([...result.bytes],jpg);
});
test('decodes v2.4 frame unsync with a grouping identity and length indicator',()=>{
  const jpg=[255,216,255,224,33,255,0,9,255,217];
  const body=make('image/jpeg',jpg,0,3,4).subarray(10);
  const wrapped=unsync(Buffer.from([3,...safe(body.length),...body]));
  const frame=Buffer.from([...bytes('APIC'),...safe(wrapped.length),0,0x43,...wrapped]);
  const result=mp3CoverFrame(tag(4,frame));
  assert.deepEqual([...result.bytes],jpg);
});
test('recognizes WebP with a generic MIME and handles tags beyond 2 MiB',()=>{
  const data=Buffer.from([...bytes('RIFF'),10,0,0,0,...bytes('WEBPVP8 '),0,0]);
  const filler=Buffer.alloc(3*1024*1024);
  const header=Buffer.alloc(10);
  header.write('TXXX');
  header.writeUInt32BE(filler.length,4);
  const source=tag(3,header,filler,make('application/octet-stream',data));
  const result=mp3CoverFrame(source);
  assert.equal(result.type,'image/webp');
  assert.deepEqual(result.bytes,data);
});
test('direct image rejects SVG and oversize inputs before decoding',async()=>{
  const {readSongCoverImage}=await import('./profile-song-cover.js');
  assert.equal(await readSongCoverImage(new Blob(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'])),'');
  assert.equal(await readSongCoverImage({size:16*1024*1024,slice(){throw Error('must not read')}}),'');
});
