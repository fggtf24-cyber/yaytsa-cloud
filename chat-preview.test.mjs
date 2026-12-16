import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const source = readFileSync(new URL('./social.js', import.meta.url), 'utf8');
const range = source.slice(source.indexOf('  const deletedChatPreview'), source.indexOf('  function drawChatList()'));
const summary = source.match(/^  const summary = .+$/m)[0];
const preview = new Function('const me = () => "egor", T = s => s, ms = n => n || 0, shownName = uid => ({black:"Блэк 52",egor:"Егор"})[uid];\n' + summary + '\n' + range + '\nreturn chatPreview;')();
test('nickname for another sender, You only for the viewer', () => {
  assert.deepEqual(preview({ lastFrom:'black', lastText:'Привет' }), {label:'Блэк 52:', text:'Привет'});
  assert.deepEqual(preview({ lastFrom:'egor', lastText:'Привет' }), {label:'Вы:', text:'Привет'});
});
test('existing stale sender is corrected from the real latest message in the open room', () => {
  assert.deepEqual(preview({lastAt:3,lastFrom:'egor',lastText:'Привет'}, {createdAt:2,from:'black',text:'Привет'}), {label:'Блэк 52:',text:'Привет'});
  assert.deepEqual(preview({lastAt:3,lastFrom:'egor',lastText:'Новое'}, {createdAt:2,from:'black',text:'Старое'}), {label:'Вы:',text:'Новое'});
});
test('deleted marker has no author unless the live history contains a previous message', () => {
  assert.deepEqual(preview({lastFrom:'egor',lastText:'Сообщение удалено'}), {label:'',text:'Сообщение удалено'});
  assert.deepEqual(preview({lastFrom:'egor',lastText:'Message deleted',lastAt:3}, {createdAt:2,from:'black',text:'Привет'}), {label:'Блэк 52:',text:'Привет'});
  assert.deepEqual(preview({lastFrom:'egor',lastText:''}), {label:'',text:''});
});

test('closing a group on mobile keeps its checked last author, but never overrides newer previews', () => {
  const { remember, lookup, leave } = new Function(
    'let roomId = "g", roomMsgs = []; const checkedChatPreviews = new Map(); const ms = x => x || 0;\n' +
    range + '\nreturn {remember:checkChatPreview,lookup:latestForChatPreview,leave:()=>{roomId=null}};'
  )();
  const chat = {id:'g',lastAt:3,lastFrom:'egor',lastText:'same'};
  remember(chat,{from:'black',createdAt:2,text:'same'});
  leave();
  assert.equal(lookup(chat).from,'black');
  assert.equal(lookup({...chat,lastAt:4,lastText:'newer'}),null);
  assert.equal(lookup({...chat,id:'other'}),null);
});
