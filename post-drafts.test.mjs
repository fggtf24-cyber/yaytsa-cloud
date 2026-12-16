import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const social = readFileSync(new URL('./social.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
const code = social.slice(social.indexOf('  const postDraftFields ='), social.indexOf('  const submitTabs ='));
const run = () => {
  const editors = { title: { value: '' }, body: { value: '' }, tag: { value: '' }, update: { checked: false } };
  const writes = [], events = {};
  const form = { elements: editors, dataset: {}, draftOwner: 'a', querySelector: () => null };
  let uid = 'a';
  const context = vm.createContext({ view:{ querySelector:()=>form }, me:()=>uid, putPostDraft:(id,data,create)=>writes.push({id,data,create}),
    crypto:{randomUUID:()=> 'first'}, addEventListener:(name, cb)=>{events[name]=cb;}, form });
  vm.runInContext(code + `\nform.draftFields=JSON.stringify(postDraftFields(form)); form.draftRoute=postComposerKey({name:'submit'}); this.before=preparePostComposer;`, context);
  return { editors, form, writes, leave:r=>context.before(r), pagehide:events.pagehide, changeUser:u=>{uid=u;} };
};
test('active typing and same route rerender do not save; leaving creates one draft', () => {
  const x = run(); x.editors.title.value = 'hello';
  assert.equal(x.leave({name:'submit'}), true);
  assert.equal(x.writes.length, 0);
  assert.equal(x.leave({name:'submit', drafts:true}), false);
  assert.equal(x.writes.length, 1);
  assert.equal(x.writes[0].data.title, 'hello');
  assert.equal(x.writes[0].create, true);
  x.pagehide();
  assert.equal(x.writes.length, 1);
});
test('existing draft update is deferred and clearing it deletes it on leave', () => {
  const x = run(); x.form.dataset.draftId = 'existing';
  x.editors.body.value = 'updated';
  assert.equal(x.leave({name:'submit'}), true);
  x.leave({name:'apps'});
  assert.equal(x.writes[0].id, 'existing');
  assert.equal(x.writes[0].create, false);
  x.editors.body.value = '';
  x.leave({name:'feed'});
  assert.equal(x.writes[1].data, null);
});
test('pagehide preserves unfinished draft, published or switched account never resurrects it', () => {
  const x = run(); x.editors.title.value = 'secret'; x.changeUser('b'); x.pagehide();
  x.changeUser('a'); x.form.postPublished = true; x.pagehide();
  assert.equal(x.writes.length, 0);
  x.form.postPublished = false; x.pagehide();
  assert.equal(x.writes[0].data.title, 'secret');
});
test('same route re-render retains images and video, auth and router use transition hook', () => {
  const x = run();
  x.form.postVideo={}; assert.equal(x.leave({name:'submit'}), true);
  x.form.postVideo=null; x.form.querySelector=()=>({}); assert.equal(x.leave({name:'submit'}), true);
  assert.match(app, /social\.preparePostComposer\(r\)/);
  assert.match(app, /social\.preparePostComposer\(null\);\s*user = u;/);
  assert.equal(social.match(/savePostDraft\(/g).length, 3);
});
