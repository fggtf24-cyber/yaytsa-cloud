import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { validWave } from './voice-wave.js';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('./social.js', import.meta.url), 'utf8');
const body = source.slice(source.indexOf('  const CHAT_FORWARD_ENABLED'), source.indexOf('  function resizeChatInput'));
function fixture() {
  const values = new Map(), writes = [], reads = [];
  const ctx=vm.createContext({
    T: x=>x, savedChatId: uid=>'saved~'+uid, chats: [
      { id:'accessible', group:true, name:'Team', members:['me','friend'] },
      { id:'outside', group:true, name:'Hidden', members:['friend'] },
      { id:'quiet', members:['me','blocked'] },
      { id:'dm', members:['me','friend'] },
    ],
    allows: uid=>uid!=='blocked', peerOf: c=>c.members[1],
    shownName: uid=>uid, handle: uid=>uid, MSG_ID:/^[\w-]{1,128}$/, textLimit:()=>2000,
    DATA_IMAGE:/^data:image\/png;base64,[A-Za-z0-9+/=]+$/,
    AUDIO_DATA:/^data:audio\/webm;base64,[A-Za-z0-9+/=]+$/, VOICE_MAX:3000000,
    validWave, stickerSrc: sticker=>sticker==='egg01'?'egg01.webp':'',
    summary: m=>(m.text || '[attachment]').slice(0,200),
    ref:(...p)=>Object.assign(new String(p.join('/')),{id:p.at(-1)}),
    F:()=>({
      getDoc:async p=>{reads.push(String(p));return {data:()=>values.get(String(p))};},
      serverTimestamp:()=>42,
      writeBatch:()=>({set:(...args)=>writes.push(['set',...args]),update:(...args)=>writes.push(['update',...args]),commit:async()=>{writes.push(['commit']);}}),
    }), ctx:{ db:{} },
  });
  vm.runInContext(body+'\nthis.targets=forwardTargets;this.prepare=prepareForward;this.commit=commitForward;',ctx);
  return { ...ctx, values, writes, reads };
}
test('destination list excludes inaccessible and blocked and includes Saved',()=>{
  const f=fixture();
  assert.equal(Array.from(f.targets('me'),d=>d.id).join(','),'saved~me,accessible,dm');
});
test('forward copies exact text and known sticker but no source metadata',async ()=>{
  const f=fixture();
  const item=await f.prepare('secret',{id:'origin',text:'Hi \n there', from:'private-uid',reply:{id:'another'},sticker:'egg01'});
  assert.equal(JSON.stringify(item.record),JSON.stringify({text:'Hi \n there',forwarded:true,sticker:'egg01'}));
  await f.commit({id:'dm',saved:false},'me',item,'random',7);
  assert.equal(String(f.writes[1][1]),'chats/dm/msgs/random_07');
  assert.equal(f.writes[1][2].from,'me');
  assert.doesNotMatch(JSON.stringify(f.writes),/secret|private-uid|origin|another/);
});
test('voice forwarding requires every part and preserves bytes and metadata',async()=>{
  const f=fixture();
  const m={id:'voice',media:'voice',secs:10,parts:2,text:'',wave:'1234567890'.repeat(3)+'123456'};
  f.values.set('chats/secret/media/voice',{data:'data:audio/webm;base64,QU'});
  await assert.rejects(f.prepare('secret',m),/asset/);
  assert.equal(f.writes.length,0);
  f.values.set('chats/secret/media/voice_1',{data:'JD'});
  const item=await f.prepare('secret',m);
  assert.equal(Array.from(item.chunks).join(''),'data:audio/webm;base64,QUJD');
  assert.equal(item.record.parts,2);
  assert.equal(item.record.secs,10);
  assert.equal(item.record.wave,m.wave);
  await f.commit({id:'saved~me',saved:true},'me',item,'random',0);
  assert.equal(String(f.writes[0][1]),'chats/saved~me');
  assert.equal(String(f.writes[3][1]),'chats/saved~me/media/random_00_1');
});
test('photos are copied intact; invalid voice and long text rejected before reads',async()=>{
  const f=fixture();
  await assert.rejects(f.prepare('secret',{id:'a',text:'a'.repeat(2001)}),/limit-text/);
  await assert.rejects(f.prepare('secret',{id:'a',text:'',media:'voice',secs:2,parts:90}),/asset/);
  assert.equal(f.reads.length,0);
  f.values.set('chats/secret/media/photo',{data:'data:image/png;base64,QUJD'});
  const p=await f.prepare('secret',{id:'photo',text:'caption',media:'image',ratio:1.55});
  assert.equal(p.record.ratio,1.55);
  assert.equal(p.record.text,'caption');
  assert.equal(p.chunks[0],'data:image/png;base64,QUJD');
});
