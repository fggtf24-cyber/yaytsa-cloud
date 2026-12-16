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
  return Buffer.from([...bytes('ID3'),version,0,0,...safe(b.length),...b]);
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
