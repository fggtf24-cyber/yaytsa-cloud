import test from 'node:test';
import assert from 'node:assert/strict';
import { SONG_CHUNK, SONG_MAX, SONG_SLOTS, mp3Header, songPartCount, songTitle, validSong } from './profile-song.js';

test('MP3 header and upload limits', () => {
  assert.equal(songTitle(' Tune.MP3'),'Tune');
  assert.equal(songTitle('x'.repeat(150)+'.mp3').length,100);
  assert(mp3Header(new Uint8Array([0x49,0x44,0x33])));
  assert(mp3Header(new Uint8Array([0xff,0xfb,0xa0])));
  assert(!mp3Header(new Uint8Array([0xff,0xf1,0x03])));
  assert(!mp3Header(new Uint8Array([0x4f,0x67,0x67])));
  assert.equal(SONG_SLOTS,8);
  assert.equal(songPartCount(SONG_CHUNK + 1),2);
  assert.equal(songPartCount(SONG_MAX),8);
});
test('track metadata rejects corrupted sizes and revision IDs', () => {
  const song={title:'Tune',version:'a'.repeat(32),bytes:SONG_MAX,parts:8};
  assert(validSong(song));
  for (const patch of [{parts:7},{bytes:SONG_MAX+1},{version:'<bad>'},{title:' '},{bytes:0}]) assert(!validSong({...song,...patch}));
});

test('custom volume control applies gain and remembers the value; seek updates position', async () => {
  const { readFileSync }=await import('node:fs');
  const src=readFileSync(new URL('./social.js',import.meta.url),'utf8');
  const code=src.slice(src.indexOf('  const songVolumeKey'),src.indexOf('  async function playProfileSong'));
  function element(value='') {
    return { value, textContent:'', events:{}, attrs:{},
      addEventListener(name,fn){this.events[name]=fn},
      setAttribute(k,v){this.attrs[k]=v}, matches(){return false} };
  }
  const seek=element(), volume=element('72'), pos=element(), duration=element(), button=element();
  const audio=Object.assign(element(),{duration:186,currentTime:4,paused:false,volume:1});
  const stash=new Map([['yc:profile-song-volume','0.72']]);
  const slot={hidden:true, append(node){this.node=node},
    querySelector(selector){return {'[data-song-seek]':seek,'[data-song-volume]':volume,'[data-song-position]':pos,'[data-song-duration]':duration}[selector]}};
  const get=Function('localStorage','document','T','clock','ICON',code+'return {wireSongControls,rememberedSongVolume};');
  const f=get({getItem:k=>stash.get(k)??null,setItem:(k,v)=>stash.set(k,v)}, {activeElement:null}, x=>x,
    n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'),{play:'▶',pause:'pause'});
  assert.equal(f.rememberedSongVolume(),.72);
  const gain={gain:{value:1}};
  f.wireSongControls(slot,button,{audio,gain});
  assert.equal(gain.gain.value,.72);
  assert.match(slot.innerHTML,/data-song-volume/);
  assert.equal(slot.hidden,false);
  assert.equal(pos.textContent,'0:04');
  assert.equal(duration.textContent,'3:06');
  volume.value='35'; volume.events.input(); volume.events.change();
  assert.equal(gain.gain.value,.35);
  assert.equal(f.rememberedSongVolume(),.35);
  assert.equal(volume.attrs['aria-valuetext'],'35%');
  seek.value='62'; seek.events.input(); audio.events.timeupdate();
  assert.equal(audio.currentTime,62);
  assert.equal(pos.textContent,'1:02');
});

test('compression changes only files above 5 MiB and retains valid MP3 encoding', async () => {
  const { compressProfileSong, songEncodingPlan } = await import('./profile-song-compress.js');
  const { encodeProfileMp3 } = await import('./profile-song-encoder.js');
  const shortFile={size:SONG_MAX};
  assert.equal(await compressProfileSong(shortFile),shortFile);
  await assert.rejects(compressProfileSong({size:15*1024*1024+1}),/too large/);
  assert.deepEqual(songEncodingPlan(240),{kbps:160,sampleRate:44100,channels:2});
  assert.equal(songEncodingPlan(721),null);
  for (const [seconds,frequency] of [[240,44100],[720,32000]]) {
    const plan=songEncodingPlan(seconds), left=new Float32Array(frequency*1);
    for(let i=0;i<left.length;i++) left[i]=Math.sin(i*.065)*.25;
    const bytes=new Uint8Array(encodeProfileMp3({...plan,left,right:left.slice()}));
    assert(bytes.length>1000&&bytes.length<30000);
    assert(mp3Header(bytes));
  }
});
