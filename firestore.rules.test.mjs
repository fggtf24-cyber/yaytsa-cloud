// Проверка firestore.rules на эмуляторе (нужны Java 21+, firebase-tools, firebase и @firebase/rules-unit-testing):
// firebase emulators:exec --project demo-yaytsa --only firestore "node firestore.rules.test.mjs"
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, writeBatch, collection, query, where, serverTimestamp, deleteField, increment, arrayUnion, arrayRemove, Bytes } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-yaytsa',
  firestore: { rules: readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
});
const ADMIN = 'admin@test.dev';
const google = (email) => ({ email, email_verified: true, firebase: { sign_in_provider: 'google.com' } });
const as = (uid, token = { email: `${uid}@t.dev`, firebase: { sign_in_provider: 'password' } }) => env.authenticatedContext(uid, token).firestore();
const alice = as('alice'), bob = as('bob'), admin = as('adm', google(ADMIN)), anon = env.unauthenticatedContext().firestore();

await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  await setDoc(doc(db, 'admins', ADMIN), {});
  for (const u of ['alice', 'bob', 'adm']) await setDoc(doc(db, 'profiles', u), { username: u, name: u, photo: '', bio: '', createdAt: new Date() });
  await setDoc(doc(db, 'apps', 'app1'), { name: 'A', authorUid: 'alice' });
  await setDoc(doc(db, 'posts', 'pa'), { uid: 'alice', title: 't', body: '', appId: 'app1', score: 0, commentCount: 0, createdAt: new Date() });
  await setDoc(doc(db, 'posts', 'p0'), { uid: 'bob', title: 't', body: '', appId: '', score: 0, commentCount: 0, createdAt: new Date() });
});

let n = 0;
const ok = async (name, p) => { await assertSucceeds(p); n++; console.log('  ok  ', name); };
const no = async (name, p) => { await assertFails(p); n++; console.log('  deny', name); };

// Самоапвоут
const post = (db, id, uid, score = 1) => { const b = writeBatch(db);
  b.set(doc(db, 'posts', id), { uid, title: 'x', body: '', appId: '', score, commentCount: 0, createdAt: serverTimestamp() });
  b.set(doc(db, 'votes', `p_${id}_${uid}`), { uid, kind: 'p', target: id, v: 1 }); return b.commit(); };
await ok('пост со своим голосом', post(alice, 'p1', 'alice'));
await no('счёт 5 при создании', post(alice, 'p2', 'alice', 5));
await no('счёт 1 без голоса', setDoc(doc(alice, 'posts', 'p3'), { uid: 'alice', title: 'x', body: '', appId: '', score: 1, commentCount: 0, createdAt: serverTimestamp() }));
await ok('старый клиент: счёт 0', setDoc(doc(alice, 'posts', 'p4'), { uid: 'alice', title: 'x', body: '', appId: '', score: 0, commentCount: 0, createdAt: serverTimestamp() }));
const upd = (db, id, uid, appId, update) => setDoc(doc(db, 'posts', id), { uid, title: 'x', body: '', appId, score: 0, commentCount: 0, createdAt: serverTimestamp(), update });
await ok('обновление своей программы', upd(alice, 'p4u', 'alice', 'app1', true));
await no('обновление чужой программы', upd(bob, 'p4b', 'bob', 'app1', true));
await no('обновление без программы', upd(alice, 'p4n', 'alice', '', true));
await no('update только true', upd(alice, 'p4f', 'alice', 'app1', 'да'));
await ok('отметить старый пост обновлением', updateDoc(doc(alice, 'posts', 'pa'), { update: true, editedAt: serverTimestamp() }));
await no('не разработчик не отметит пост без программы', updateDoc(doc(alice, 'posts', 'p4'), { update: true, editedAt: serverTimestamp() }));
// Пост «Новая программа» при одобрении заявки
const release = (db, appId, uid, appData = { name: 'C', authorUid: 'alice', community: true }, id = `release_${appId}`) => { const b = writeBatch(db);
  b.set(doc(db, 'apps', appId), appData);
  b.set(doc(db, 'posts', id), { uid, title: 'C', body: '', appId, score: 0, commentCount: 0, createdAt: serverTimestamp(), release: true });
  return b.commit(); };
await ok('админ: пост о новой программе от автора', release(admin, 'capp1', 'alice'));
await no('пост о программе не от её автора', release(admin, 'capp2', 'bob'));
await ok('официальная программа: пост от автора', release(admin, 'capp3', 'alice', { name: 'C', authorUid: 'alice' }));
await ok('официальная без автора: пост от админа', release(admin, 'capp5', 'adm', { name: 'C', authorUid: '' }));
await no('официальная без автора: не от чужого имени', release(admin, 'capp6', 'bob', { name: 'C', authorUid: '' }));
await no('пост к уже существующей программе', release(admin, 'app1', 'alice', { name: 'A', authorUid: 'alice' }));
await no('пост о программе под чужим id', release(admin, 'capp4', 'alice', undefined, 'whatever'));
await no('пользователь не ставит release', setDoc(doc(alice, 'posts', 'release_app1'), { uid: 'alice', title: 'x', body: '', appId: 'app1', score: 0, commentCount: 0, createdAt: serverTimestamp(), release: true }));
const comment = (db, id, uid, extra = {}, body = 'hi') => { const b = writeBatch(db);
  b.set(doc(db, 'tcomments', id), { postId: 'p0', parentId: '', uid, body, score: 1, deleted: false, createdAt: serverTimestamp(), ...extra });
  b.set(doc(db, 'votes', `c_${id}_${uid}`), { uid, kind: 'c', target: id, v: 1 });
  b.update(doc(db, 'posts', 'p0'), { commentCount: increment(1) }); return b.commit(); };
await ok('комментарий со своим голосом', comment(alice, 'c1', 'alice'));
await ok('только картинка', comment(alice, 'c2', 'alice', { image: 'data:image/gif;base64,AAAA' }, ''));
await no('пустой без картинки', comment(alice, 'c3', 'alice', {}, ''));
await no('картинка больше лимита', comment(alice, 'c4', 'alice', { image: 'x'.repeat(800001) }));
{ const b = writeBatch(alice); b.set(doc(alice, 'votes', 'c_c1_alice'), { uid: 'alice', kind: 'c', target: 'c1', v: 0 }); b.update(doc(alice, 'tcomments', 'c1'), { score: increment(-1) });
  await ok('снять свой голос', b.commit()); }
await ok('удалить свой с картинкой (мягко)', updateDoc(doc(alice, 'tcomments', 'c2'), { body: '', deleted: true, image: deleteField(), editedAt: serverTimestamp() }));
await no('подменить картинку', comment(bob, 'c5', 'bob', { image: 'data:image/gif;base64,AAAA' }).then(() => updateDoc(doc(bob, 'tcomments', 'c5'), { image: 'data:image/gif;base64,BBBB', editedAt: serverTimestamp() })));
await ok('админ стирает чужой', updateDoc(doc(admin, 'tcomments', 'c5'), { body: '', deleted: true, image: deleteField() }));

await ok('комментарий-стикер', comment(alice, 'cs1', 'alice', { sticker: 'laugh' }, ''));
await no('слишком длинный стикер', comment(alice, 'cs2', 'alice', { sticker: 'x'.repeat(21) }, ''));
await ok('стикер стирается с комментарием', updateDoc(doc(alice, 'tcomments', 'cs1'), { body: '', deleted: true, sticker: deleteField(), editedAt: serverTimestamp() }));
{ const b = writeBatch(alice); const id = ['alice', 'bob'].sort().join('_');
  b.set(doc(alice, 'chats', id), { members: ['alice', 'bob'], lastText: 'Стикер', lastFrom: 'alice', lastAt: serverTimestamp(), seen: {} });
  b.set(doc(collection(alice, 'chats', id, 'msgs')), { from: 'alice', text: '', sticker: 'love', createdAt: serverTimestamp() });
  await ok('стикер в личке', b.commit()); }
const media = (db, chat, id, uid, kind, withFile = true) => { const b = writeBatch(db);
  b.set(doc(db, 'chats', chat, 'msgs', id), { from: uid, text: '', media: kind, ...(kind === 'voice' ? { secs: 5 } : { ratio: 1.5 }), createdAt: serverTimestamp() });
  if (withFile) b.set(doc(db, 'chats', chat, 'media', id), { from: uid, data: 'data:image/jpeg;base64,AA' }); return b.commit(); };
await ok('фото в личке', media(alice, 'alice_bob', 'm1', 'alice', 'image'));
await ok('голосовое в личке', media(alice, 'alice_bob', 'm2', 'alice', 'voice'));
{ const b = writeBatch(alice); const id = 'm5';
  b.set(doc(alice, 'chats', 'alice_bob', 'msgs', id), { from: 'alice', text: '', media: 'voice', secs: 90, parts: 2, createdAt: serverTimestamp() });
  b.set(doc(alice, 'chats', 'alice_bob', 'media', id), { from: 'alice', data: 'AA' });
  b.set(doc(alice, 'chats', 'alice_bob', 'media', id + '_1'), { from: 'alice', data: 'BB' });
  await ok('длинное голосовое частями', b.commit()); }
await no('отметка без файла', media(alice, 'alice_bob', 'm3', 'alice', 'image', false));
await no('чужой тип файла', media(alice, 'alice_bob', 'm4', 'alice', 'video'));
await ok('собеседник видит файл', getDoc(doc(bob, 'chats', 'alice_bob', 'media', 'm1')));
await no('посторонний не видит файл', getDoc(doc(admin, 'chats', 'alice_bob', 'media', 'm1')));
await no('пустое сообщение', setDoc(doc(collection(alice, 'chats', 'alice_bob', 'msgs')), { from: 'alice', text: '', createdAt: serverTimestamp() }));

// Лимиты текста: 2 000 без Prime, 8 000 с Prime, включая правку и отложенные сообщения.
{
  const chat = 'alice_bob';
  await env.withSecurityRulesDisabled(async c => {
    await updateDoc(doc(c.firestore(), 'profiles', 'bob'), { premium: { until: null } });
  });
  const msg = (db, id) => doc(db, 'chats', chat, 'msgs', id);
  const send = (db, uid, id, n) => setDoc(msg(db, id), { from: uid, text: 'a'.repeat(n), createdAt: serverTimestamp() });
  const edit = (db, id, n) => updateDoc(msg(db, id), { text: 'x'.repeat(n), edited: serverTimestamp() });
  const scheduled = (db, uid, id, n) => setDoc(doc(db, 'scheduled', id), { uid, kind: 'msg', chatId: chat, text: 'a'.repeat(n), at: new Date(Date.now() + 3600000), createdAt: serverTimestamp() });
  await ok('без Prime: 2000 символов', send(alice, 'alice', 'limit-free', 2000));
  await no('без Prime: 2001 символ', send(alice, 'alice', 'limit-free-over', 2001));
  await no('без Prime: правка до 2001 символа', edit(alice, 'limit-free', 2001));
  await ok('Prime: 8000 символов', send(bob, 'bob', 'limit-prime', 8000));
  await no('Prime: 8001 символ', send(bob, 'bob', 'limit-prime-over', 8001));
  await no('участник не правит чужой текст', edit(alice, 'limit-prime', 100));
  await ok('Prime: правка до 8000 символов', edit(bob, 'limit-prime', 8000));
  await no('Prime: правка до 8001 символа', edit(bob, 'limit-prime', 8001));
  await ok('Prime: отложенные 8000 символов', scheduled(bob, 'bob', 'limit-scheduled', 8000));
  await no('Prime: отложенные 8001 символ', scheduled(bob, 'bob', 'limit-scheduled-over', 8001));
  await no('без Prime: отложенное сообщение', scheduled(alice, 'alice', 'limit-scheduled-free', 1));
  await env.withSecurityRulesDisabled(async c => {
    await updateDoc(doc(c.firestore(), 'profiles', 'bob'), { premium: deleteField() });
  });
}

// Избранное принадлежит только создателю и не использует настройки входящих ЛС.
{
  const path = 'saved~alice';
  const chat = db => doc(db, 'chats', path);
  const msg = (db, id) => doc(db, 'chats', path, 'msgs', id);
  const header = (uid, members = [uid]) => ({ members, lastText: 'note', lastFrom: uid, lastAt: serverTimestamp(), seen: {} });
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'profiles', 'alice'), { dm: 'none' }));
  await no('чужой не резервирует id Избранного группой', setDoc(chat(bob), { ...header('bob', ['bob', 'alice']), group: true, owner: 'bob', name: 'not saved' }));
  await no('Избранное нельзя создать с чужим участником', setDoc(chat(alice), header('alice', ['alice', 'bob'])));
  const batch = writeBatch(alice);
  batch.set(chat(alice), header('alice'));
  batch.set(msg(alice, 'note'), { from: 'alice', text: 'private', createdAt: serverTimestamp() });
  await ok('владелец пишет себе даже с закрытыми ЛС', batch.commit());
  await ok('владелец читает заметку', getDoc(msg(alice, 'note')));
  await no('чужой не читает Избранное', getDoc(chat(bob)));
  await no('чужой не читает сообщения Избранного', getDoc(msg(bob, 'note')));
  await no('чужой не пишет в Избранное', setDoc(msg(bob, 'bad'), { from: 'bob', text: 'intrusion', createdAt: serverTimestamp() }));
  await no('в Избранное нельзя добавить участника', updateDoc(chat(alice), { members: ['alice', 'bob'] }));
  await ok('владелец редактирует сообщение', updateDoc(msg(alice, 'note'), { text: 'new', edited: serverTimestamp() }));
  await no('чужой не видит проекты Избранного', getDocs(collection(bob, 'chats', path, 'projects')));
  const first = writeBatch(bob), personal = 'saved~bob';
  first.set(doc(bob, 'chats', personal), header('bob'));
  first.set(doc(bob, 'chats', personal, 'projects', 'p'), { name: 'Private', from: 'bob', createdAt: serverTimestamp() });
  await ok('первое действие в Избранном — создать проект', first.commit());
  const noteTask = doc(bob, 'chats', personal, 'tasks', 't');
  await ok('владелец создаёт задачу в Избранном', setDoc(noteTask, { from:'bob', text:'Private', done:false, createdAt:serverTimestamp(), project:'p' }));
  await no('чужой не читает задачи Избранного', getDoc(doc(alice, 'chats', personal, 'tasks', 't')));
  await no('чужой не меняет задачи Избранного', updateDoc(doc(alice, 'chats', personal, 'tasks', 't'), { done:true }));
  await ok('владелец меняет положение задачи в Избранном', updateDoc(noteTask, { rank:'000000000000123:t' }));
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'profiles', 'alice'), { dm: deleteField() }));
}

// Общий список задач не меняет переписку и закрыт от посторонних.
const taskRef = (db, chat, id = 'task') => doc(db, 'chats', chat, 'tasks', id);
const taskData = (from, text = 'Проверить чат') => ({ from, text, done: false, createdAt: serverTimestamp() });
await ok('задача в существующем чате', setDoc(taskRef(alice, 'alice_bob'), taskData('alice')));
{
  const path = 'alice_bob';
  const task = taskRef(alice, path, 'message-task');
  const data = taskData('alice');
  await no('источник задачи должен существовать в том же чате', setDoc(task, { ...data, sourceMessageId: 'note' }));
  await no('источник задачи не принимает путь', setDoc(task, { ...data, sourceMessageId: 'saved~alice/msgs/note' }));
  await no('источник задачи должен быть строкой', setDoc(task, { ...data, sourceMessageId: 7 }));
  await ok('участник создаёт задачу из сообщения своего чата', setDoc(task, { ...data, sourceMessageId: 'limit-free' }));
  await no('нельзя изменить источник при отметке задачи', updateDoc(task, { done: true, sourceMessageId: 'limit-prime' }));
  await no('нельзя удалить источник после создания', updateDoc(task, { sourceMessageId: deleteField() }));
  await no('посторонний не создаёт задачу из сообщения', setDoc(taskRef(admin, path, 'foreign-source'), { ...taskData('adm'), sourceMessageId: 'limit-free' }));
  await ok('отметка задачи сохраняет ссылку на сообщение', updateDoc(task, { done: true }));
  assert.equal((await getDoc(task)).data().sourceMessageId, 'limit-free');
}
{
  const attrib = db => taskRef(db, 'alice_bob', 'attribution');
  const rank = '000000000000010:attribution';
  const done = who => ({ done: true, doneAt: serverTimestamp(), doneBy: who, doneByAt: serverTimestamp() });
  await ok('создать задачу для проверки автора', setDoc(attrib(alice), taskData('alice')));
  await no('нельзя завершить от лица другого участника', updateDoc(attrib(bob), done('alice')));
  await no('посторонний не меняет порядок', updateDoc(attrib(admin), { rank }));
  await no('неверный ключ порядка', updateDoc(attrib(bob), { rank: 'invalid' }));
  await no('перестановка не меняет содержимое', updateDoc(attrib(bob), { rank, text: 'Другое' }));
  await ok('участник меняет порядок', updateDoc(attrib(bob), { rank }));
  await ok('записать своего автора выполнения', updateDoc(attrib(bob), done('bob')));
  assert.equal((await getDoc(attrib(alice))).data().doneBy, 'bob');
  await no('закрытую нельзя переставить', updateDoc(attrib(bob), { rank: '000000000000011:attribution' }));
  await ok('повторное открытие очищает атрибуцию', updateDoc(attrib(alice), { done: false, doneAt: deleteField(), doneBy: deleteField(), doneByAt: deleteField() }));
  assert.equal((await getDoc(attrib(alice))).data().doneBy, undefined);
}

{
  const project = db => doc(db, 'chats', 'alice_bob', 'projects', 'first');
  const data = { name: 'Сайт', from: 'alice', createdAt: serverTimestamp() };
  await ok('участник создаёт проект', setDoc(project(alice), data));
  await ok('собеседник видит проект', getDoc(project(bob)));
  await no('посторонний не видит проект', getDoc(project(admin)));
  const task = taskRef(bob, 'alice_bob', 'nested');
  await no('нет такого проекта', setDoc(task, { ...taskData('bob'), project: 'missing' }));
  await ok('новая задача проекта', setDoc(task, { ...taskData('bob'), project: 'first' }));
  await no('нельзя подделать дату архива', updateDoc(task, { done: true, doneAt: new Date(0) }));
  await ok('архив', updateDoc(task, { done: true, doneAt: serverTimestamp() }));
  await ok('собеседник меняет название проекта', updateDoc(project(bob), { name: 'Релиз' }));
  assert.equal((await getDoc(project(alice))).data().finished, undefined);
  await ok('участник завершает проект вручную', updateDoc(project(bob), { finished: true }));
  await no('посторонний не открывает проект', updateDoc(project(admin), { finished: false }));
  await no('статус проекта только логический', updateDoc(project(alice), { finished: 'yes' }));
  await no('завершение не меняет автора', updateDoc(project(bob), { finished: false, from: 'bob' }));
  await ok('автор возвращает проект в работу', updateDoc(project(alice), { finished: false }));
  await no('пустое название проекта', updateDoc(project(bob), { name: '   ' }));
  await no('слишком длинное название проекта', updateDoc(project(alice), { name: 'x'.repeat(81) }));
  await no('нельзя изменить автора проекта', updateDoc(project(bob), { name: 'Релиз', from: 'bob' }));
  await no('посторонний не переименует проект', updateDoc(project(admin), { name: 'Другой' }));
  await no('перенос в неизвестный проект', updateDoc(task, { project: 'unknown' }));
  await no('при переносе нельзя менять текст', updateDoc(task, { project: deleteField(), text: 'Другой' }));
  await no('посторонний не переносит задачу', updateDoc(taskRef(admin, 'alice_bob', 'nested'), { project: deleteField() }));
  await ok('убрать из проекта', updateDoc(task, { project: deleteField() }));
  const move = writeBatch(alice);
  move.set(doc(alice, 'chats', 'alice_bob', 'projects', 'second'), data);
  move.update(taskRef(alice, 'alice_bob', 'nested'), { project: 'second' });
  await ok('новый проект и перенос чужой задачи одной записью', move.commit());
  const moved = (await getDoc(task)).data();
  assert.equal(moved.project, 'second');
  assert.equal(moved.done, true);
  assert.ok(moved.doneAt);
  await ok('перенос в существующий проект', updateDoc(task, { project: 'first' }));
  await ok('возврат из архива', updateDoc(task, { done: false, doneAt: deleteField() }));
}
const taskNote = (db, type, commentId, from, to) => setDoc(doc(db, 'notifications', `${type}_${commentId}_${to}`), {
  type, commentId, from, to, appId: 'alice_bob', fromName: from, text: 'Тест', createdAt: serverTimestamp(), read: false,
});
await ok('отключить уведомления лички', updateDoc(doc(bob, 'chats', 'alice_bob'), { 'muted.bob': true }));
await no('в тихом чате уведомление не создаётся', taskNote(alice, 'task', 'task', 'alice', 'bob'));
await ok('включить уведомления лички', updateDoc(doc(bob, 'chats', 'alice_bob'), { 'muted.bob': false }));
await ok('уведомление о задаче', taskNote(alice, 'task', 'task', 'alice', 'bob'));
await no('повтор уведомления', taskNote(alice, 'task', 'task', 'alice', 'bob'));
await no('нельзя уведомить постороннего', taskNote(alice, 'task', 'task', 'alice', 'adm'));
await no('нельзя уведомлять о чужой задаче', taskNote(bob, 'task', 'task', 'bob', 'alice'));
await ok('собеседник читает задачи', getDocs(collection(bob, 'chats', 'alice_bob', 'tasks')));
await ok('собеседник отмечает задачу', updateDoc(taskRef(bob, 'alice_bob'), { done: true }));
assert.equal((await getDoc(taskRef(alice, 'alice_bob'))).data().done, true);
await ok('можно снять отметку', updateDoc(taskRef(alice, 'alice_bob'), { done: false }));
await no('посторонний не видит задачи', getDocs(collection(admin, 'chats', 'alice_bob', 'tasks')));
await no('посторонний не отмечает задачу', updateDoc(taskRef(admin, 'alice_bob'), { done: true }));
await no('отметкой нельзя изменить текст', updateDoc(taskRef(bob, 'alice_bob'), { done: true, text: 'Другой текст' }));
await no('отметка должна быть логической', updateDoc(taskRef(bob, 'alice_bob'), { done: 'да' }));
await no('задачу нельзя создать от другого', setDoc(taskRef(alice, 'alice_bob', 'fake'), taskData('bob')));
await no('текст задачи ограничен', setDoc(taskRef(alice, 'alice_bob', 'long'), taskData('alice', 'x'.repeat(241))));
{
  const taskId = 'task';
  const entry = (db, id) => doc(db, 'chats', 'alice_bob', 'taskEntries', id);
  const chunk = (db, id, part) => doc(db, 'chats', 'alice_bob', 'taskEntries', id, 'chunks', String(part));
  const comment = (from, text, target = taskId) => ({ kind: 'comment', taskId: target, from, text, createdAt: serverTimestamp() });
  const file = (size, parts) => ({ kind: 'file', taskId, from: 'alice', name: 'test.txt', size, parts, createdAt: serverTimestamp() });
  const multiline = 'Что сделал\n- Создал [файл запуска]\n- Проверил чат с телефона';
  await ok('участник оставляет многострочный комментарий', setDoc(entry(bob, 'comment'), comment('bob', multiline)));
  await ok('уведомление о комментарии к задаче', taskNote(bob, 'tcomment', 'comment', 'bob', 'alice'));
  await ok('автор меняет комментарий', updateDoc(entry(bob, 'comment'), { text: multiline + '\n- Добавил скриншот', editedAt: serverTimestamp() }));
  const saved = (await getDoc(entry(alice, 'comment'))).data();
  assert.equal(saved.text, multiline + '\n- Добавил скриншот');
  assert.equal(saved.from, 'bob');
  assert.ok(saved.editedAt);
  await no('другой участник не редактирует комментарий', updateDoc(entry(alice, 'comment'), { text: 'Чужой текст', editedAt: serverTimestamp() }));
  await no('редактирование не меняет задачу', updateDoc(entry(bob, 'comment'), { text: 'Другой текст', taskId: 'other', editedAt: serverTimestamp() }));
  await no('редактирование не оставляет пустой комментарий', updateDoc(entry(bob, 'comment'), { text: '  \n ', editedAt: serverTimestamp() }));
  await no('другой участник не удаляет комментарий', deleteDoc(entry(alice, 'comment')));
  await no('комментарий от чужого имени', setDoc(entry(alice, 'forged'), comment('bob', 'Текст')));
  await no('комментарий к отсутствующей задаче', setDoc(entry(alice, 'absent'), comment('alice', 'Текст', 'x'.repeat(20))));
  await no('комментарий из пробелов', setDoc(entry(alice, 'empty'), comment('alice', '   ')));
  await no('посторонний не читает обсуждение', getDoc(entry(admin, 'comment')));
  await no('посторонний не комментирует', setDoc(entry(admin, 'external'), comment('adm', 'Чужой чат')));
  const writeLimit = (db, from, id, n) => setDoc(entry(db, id), comment(from, 'я'.repeat(n)));
  const editLimit = (db, id, n) => updateDoc(entry(db, id), { text: 'a'.repeat(n), editedAt: serverTimestamp() });
  await ok('комментарий без Prime: 2000 символов', writeLimit(alice, 'alice', 'free-limit', 2000));
  await no('комментарий без Prime: 2001 символ', writeLimit(alice, 'alice', 'free-over', 2001));
  await no('редактирование комментария без Prime: 2001 символ', editLimit(alice, 'free-limit', 2001));
  const giveCommentPrime = until => env.withSecurityRulesDisabled(c =>
    updateDoc(doc(c.firestore(), 'profiles', 'bob'), { premium: { until } }));
  await giveCommentPrime(null);
  await ok('комментарий с Prime: 8000 символов', writeLimit(bob, 'bob', 'prime-limit', 8000));
  await no('комментарий с Prime: 8001 символ', writeLimit(bob, 'bob', 'prime-over', 8001));
  await ok('редактирование комментария с Prime: 8000 символов', editLimit(bob, 'prime-limit', 8000));
  await no('редактирование комментария с Prime: 8001 символ', editLimit(bob, 'prime-limit', 8001));
  await giveCommentPrime(new Date(Date.now() - 60000));
  await no('истёкший Prime не увеличивает лимит', editLimit(bob, 'prime-limit', 2001));
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'profiles', 'bob'), { premium: deleteField() }));
  await no('вложение без данных', setDoc(entry(alice, 'missing-data'), file(1, 1)));
  {
    const upload = writeBatch(alice);
    const size = 3 * 1024 * 1024;
    const maxChunk = 700 * 1024;
    const parts = Math.ceil(size / maxChunk);
    upload.set(entry(alice, 'attachment'), file(size, parts));
    for (let part = 0; part < parts; part++) {
      const length = Math.min(maxChunk, size - part * maxChunk);
      upload.set(chunk(alice, 'attachment', part), { data: Bytes.fromUint8Array(new Uint8Array(length)) });
    }
    await ok('вложение до 3 МБ сохраняется частями', upload.commit());
    await ok('участник читает файлы и комментарии задачи', getDocs(query(collection(bob, 'chats', 'alice_bob', 'taskEntries'), where('taskId', '==', taskId))));
    const end = await getDoc(chunk(bob, 'attachment', parts - 1));
    assert.equal(end.data().data.toUint8Array().length, size - (parts - 1) * maxChunk);
    await no('посторонний не скачивает вложение', getDoc(chunk(admin, 'attachment', 0)));
    await no('часть файла нельзя изменить', updateDoc(chunk(alice, 'attachment', 0), { data: Bytes.fromUint8Array(new Uint8Array(1)) }));
    await no('вложение нельзя изменить через правила комментариев', updateDoc(entry(alice, 'attachment'), { text: 'Комментарий', editedAt: serverTimestamp() }));
    await no('вложение нельзя удалить через правила комментариев', deleteDoc(entry(alice, 'attachment')));
  }
  await ok('автор удаляет комментарий', deleteDoc(entry(bob, 'comment')));
  assert.equal((await getDoc(entry(alice, 'comment'))).exists(), false);
}
{
  const first = writeBatch(admin);
  first.set(doc(admin, 'chats', 'adm_alice'), { members: ['adm', 'alice'], lastText: '', lastFrom: 'adm', lastAt: serverTimestamp(), seen: {} });
  first.set(taskRef(admin, 'adm_alice'), taskData('adm'));
  await ok('первая задача создаёт личный чат', first.commit());
  await ok('собеседник видит самую первую задачу', getDoc(taskRef(alice, 'adm_alice')));
}

await ok('отмечаю себя в сети', setDoc(doc(alice, 'presence', 'alice'), { at: serverTimestamp() }));
await no('время нельзя подделать', setDoc(doc(alice, 'presence', 'alice'), { at: new Date(2030, 0, 1) }));
await no('за другого нельзя', setDoc(doc(bob, 'presence', 'alice'), { at: serverTimestamp() }));
await ok('статус видят все', getDoc(doc(anon, 'presence', 'alice')));
await ok('ушёл со вкладки', setDoc(doc(alice, 'presence', 'alice'), { at: serverTimestamp(), away: true }));
await ok('свои черновики', setDoc(doc(alice, 'drafts', 'alice'), { posts: [{ id: 'a', title: 't', body: '', tag: '', at: 1 }] }));
await no('чужие черновики не прочесть', getDoc(doc(bob, 'drafts', 'alice')));
await no('лишние поля нельзя', setDoc(doc(alice, 'drafts', 'alice'), { posts: [], x: 1 }));
await no('away только true', setDoc(doc(alice, 'presence', 'alice'), { at: serverTimestamp(), away: false }));
await ok('печатаю в своём чате', setDoc(doc(alice, 'chats', 'alice_bob', 'typing', 'alice'), { at: serverTimestamp() }));
await no('печатаю за другого', setDoc(doc(alice, 'chats', 'alice_bob', 'typing', 'bob'), { at: serverTimestamp() }));
await ok('собеседник видит «печатает»', getDocs(collection(bob, 'chats', 'alice_bob', 'typing')));
await no('чужой не видит «печатает»', getDocs(collection(as('eve'), 'chats', 'alice_bob', 'typing')));
await ok('снимаю «печатаю»', deleteDoc(doc(alice, 'chats', 'alice_bob', 'typing', 'alice')));

// Группы
const group = (db, id, owner, members, extra = {}) => setDoc(doc(db, 'chats', id), { group: true, name: 'Яйца', owner, members, lastText: '', lastFrom: owner, lastAt: serverTimestamp(), seen: {}, ...extra });
await ok('создаю группу', group(alice, 'g1', 'alice', ['alice', 'bob', 'adm']));
await no('группа за чужого создателя', group(alice, 'g2', 'bob', ['alice', 'bob']));
await no('группа без меня', group(alice, 'g3', 'alice', ['bob', 'adm']));
await no('группа без названия', group(alice, 'g4', 'alice', ['alice', 'bob'], { name: '' }));
await ok('участник пишет в группу', (() => { const b = writeBatch(bob);
  b.update(doc(bob, 'chats', 'g1'), { lastText: 'hi', lastFrom: 'bob', lastAt: serverTimestamp() });
  b.set(doc(collection(bob, 'chats', 'g1', 'msgs')), { from: 'bob', text: 'hi', createdAt: serverTimestamp() }); return b.commit(); })());
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'profiles', 'eve'), { username: 'eve', name: 'e', photo: '', bio: '', createdAt: new Date() }));
const eve = as('eve');
// Закреп принадлежит той же группе и изменяется отдельно от других полей.
const gpin = db => doc(db, 'chats', 'g1');
await ok('сообщение для закрепа', setDoc(doc(bob, 'chats', 'g1', 'msgs', 'pin-real'), { from: 'bob', text: 'pin', createdAt: serverTimestamp() }));
await ok('создатель закрепляет существующее сообщение', updateDoc(gpin(alice), { pin: 'pin-real' }));
assert.equal((await getDoc(gpin(bob))).data().pin, 'pin-real');
await no('участник не открепляет', updateDoc(gpin(bob), { pin: deleteField() }));
await no('посторонний не открепляет', updateDoc(gpin(eve), { pin: deleteField() }));
await no('не закрепляет отсутствующее сообщение', updateDoc(gpin(alice), { pin: 'not-here' }));
await env.withSecurityRulesDisabled(async c => {
  const other = doc(c.firestore(), 'chats', 'outside-pin-fixture', 'msgs', 'other-room-id');
  await setDoc(other, { from: 'alice', text: 'outside', createdAt: new Date() });
});
await no('даже существующее сообщение из другого чата не закрепляется', updateDoc(gpin(alice), { pin: 'other-room-id' }));

await no('не принимает путь вместо id', updateDoc(gpin(alice), { pin: '../pin-real' }));
await no('не принимает объект вместо id', updateDoc(gpin(alice), { pin: { id: 'pin-real' } }));
await no('не совмещает снятие закрепа с заменой владельца', updateDoc(gpin(alice), { pin: deleteField(), owner: 'bob' }));
await no('не закрепляет в личном чате', updateDoc(doc(alice, 'chats', 'alice_bob'), { pin: 'pin-real' }));
await ok('автор удаляет закреплённое сообщение', deleteDoc(doc(bob, 'chats', 'g1', 'msgs', 'pin-real')));
await ok('создатель снимает устаревший закреп', updateDoc(gpin(alice), { pin: deleteField() }));
assert.ok(!('pin' in (await getDoc(gpin(bob))).data()));
await no('чужой не читает группу', getDoc(doc(eve, 'chats', 'g1')));
await no('чужой не читает сообщения', getDocs(collection(eve, 'chats', 'g1', 'msgs')));
await no('чужой не пишет в группу', setDoc(doc(collection(eve, 'chats', 'g1', 'msgs')), { from: 'eve', text: 'x', createdAt: serverTimestamp() }));
await no('участник не меняет состав', updateDoc(doc(bob, 'chats', 'g1'), { members: ['bob', 'adm', 'eve', 'alice'] }));
await ok('создатель меняет название и фото', updateDoc(doc(alice, 'chats', 'g1'), { name: 'Новые яйца', photo: 'data:image/jpeg;base64,AA' }));
await no('участник не меняет название', updateDoc(doc(bob, 'chats', 'g1'), { name: 'Моё' }));
await no('фото слишком большое', updateDoc(doc(alice, 'chats', 'g1'), { photo: 'x'.repeat(100001) }));
await ok('создатель добавляет', updateDoc(doc(alice, 'chats', 'g1'), { members: ['alice', 'bob', 'adm', 'eve'] }));
await ok('участник выключает звук у себя', updateDoc(doc(bob, 'chats', 'g1'), { 'muted.bob': true }));
await ok('и включает обратно', updateDoc(doc(bob, 'chats', 'g1'), { 'muted.bob': false }));
await no('чужую отметку не менять', updateDoc(doc(bob, 'chats', 'g1'), { 'muted.alice': true }));
await no('посторонний не выключает звук', updateDoc(doc(as('zed'), 'chats', 'g1'), { 'muted.zed': true }));
await ok('участник добавляет задачу в группу', setDoc(taskRef(bob, 'g1'), taskData('bob')));
await ok('участник выходит', updateDoc(doc(bob, 'chats', 'g1'), { members: ['alice', 'adm', 'eve'] }));
await no('вышедший не читает', getDoc(doc(bob, 'chats', 'g1')));
await no('вышедший не читает задачи группы', getDoc(taskRef(bob, 'g1')));
await ok('создатель чистит задачи при удалении группы', deleteDoc(taskRef(alice, 'g1')));
await no('участник не удаляет группу', deleteDoc(doc(eve, 'chats', 'g1')));
{ let msgs; await env.withSecurityRulesDisabled(async c => { msgs = await getDocs(collection(c.firestore(), 'chats', 'g1', 'msgs')); });
  await no('участник не удаляет сообщения', deleteDoc(doc(eve, 'chats', 'g1', 'msgs', msgs.docs[0].id)));
  await ok('создатель удаляет сообщения', deleteDoc(doc(alice, 'chats', 'g1', 'msgs', msgs.docs[0].id))); }
await ok('создатель удаляет группу', deleteDoc(doc(alice, 'chats', 'g1')));
await no('личный чат не удалить', deleteDoc(doc(alice, 'chats', 'alice_bob')));

// Комментарий к программе
const ac = (db, uid, likedBy, extra = {}) => setDoc(doc(collection(db, 'comments')), { appId: 'a', uid, name: 'n', photo: '', text: 'x', createdAt: serverTimestamp(), likedBy, ...extra });
await ok('свой лайк сразу', ac(alice, 'alice', ['alice']));
await no('чужой лайк при создании', ac(alice, 'alice', ['bob']));
await ok('картинка без текста', ac(alice, 'alice', ['alice'], { text: '', image: 'data:image/png;base64,AA' }));

// Удаление ответа на удалённый пост
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'tcomments', 'orph'), { postId: 'gone', parentId: '', uid: 'bob', body: 'x', score: 0, deleted: false, createdAt: new Date() }));
await ok('комментарий к удалённому посту стирается', deleteDoc(doc(bob, 'tcomments', 'orph')));
await no('живой чужой стереть нельзя', deleteDoc(doc(bob, 'tcomments', 'c1')));

// Логин
const name = (db, uid, u) => { const b = writeBatch(db); b.set(doc(db, 'usernames', u), { uid }); b.update(doc(db, 'profiles', uid), { username: u }); return b.commit(); };
await ok('логин из 1 символа', name(alice, 'alice', 'a'));
await no('everyone занято', name(bob, 'bob', 'everyone'));
await ok('шапка и соцсети', updateDoc(doc(alice, 'profiles', 'alice'), { banner: 'data:image/jpeg;base64,AA', links: { youtube: 'https://youtube.com/@a' } }));
await no('чужой профиль', updateDoc(doc(bob, 'profiles', 'alice'), { banner: '' }));

// Картинка поста
const imgPost = (db, id, uid, withImage = true) => { const b = writeBatch(db);
  b.set(doc(db, 'posts', id), { uid, title: 'x', body: '', appId: '', score: 1, commentCount: 0, imageRatio: 1.5, createdAt: serverTimestamp() });
  b.set(doc(db, 'votes', `p_${id}_${uid}`), { uid, kind: 'p', target: id, v: 1 });
  if (withImage) b.set(doc(db, 'postimages', id), { uid, image: 'data:image/jpeg;base64,AA' }); return b.commit(); };
await ok('пост с картинкой', imgPost(alice, 'pi1', 'alice'));
await no('отметка картинки без картинки', imgPost(alice, 'pi2', 'alice', false));
await ok('картинку видят все', getDoc(doc(anon, 'postimages', 'pi1')));
await no('картинка к чужому посту', setDoc(doc(bob, 'postimages', 'p1'), { uid: 'bob', image: 'x' }));
await no('чужую картинку не удалить', deleteDoc(doc(bob, 'postimages', 'pi1')));
await ok('автор удаляет пост', deleteDoc(doc(alice, 'posts', 'pi1')));
await ok('автор удаляет картинку', deleteDoc(doc(alice, 'postimages', 'pi1')));
// Несколько фото: images = сколько, вторая и дальше в postimages/<id>_1 …
const multiPost = (db, id, uid, n, extra = {}) => { const b = writeBatch(db);
  b.set(doc(db, 'posts', id), { uid, title: 'x', body: '', appId: '', score: 1, commentCount: 0, imageRatio: 1.5, images: n, createdAt: serverTimestamp(), ...extra });
  b.set(doc(db, 'votes', `p_${id}_${uid}`), { uid, kind: 'p', target: id, v: 1 });
  for (let i = 0; i < Math.min(n, 12); i++) b.set(doc(db, 'postimages', i ? `${id}_${i}` : id), { uid, image: 'data:image/jpeg;base64,AA' });
  return b.commit(); };
await ok('пост с тремя фото', multiPost(alice, 'pm3', 'alice', 3));
await no('11 фото', multiPost(alice, 'pm11', 'alice', 11));
await no('images = 1', multiPost(alice, 'pm1', 'alice', 1));
await no('images без imageRatio', (() => { const b = writeBatch(alice);
  b.set(doc(alice, 'posts', 'pmr'), { uid: 'alice', title: 'x', body: '', appId: '', score: 0, commentCount: 0, images: 2, createdAt: serverTimestamp() }); return b.commit(); })());
await no('фото к чужому посту по суффиксу', setDoc(doc(bob, 'postimages', 'pm3_5'), { uid: 'bob', image: 'x' }));
await no('кривой суффикс', setDoc(doc(alice, 'postimages', 'pm3_x'), { uid: 'alice', image: 'x' }));
await no('чужое второе фото не удалить', deleteDoc(doc(bob, 'postimages', 'pm3_1')));
// Правка фото в посте
await ok('пост для правки', multiPost(alice, 'pe3', 'alice', 3));
await ok('правка: два фото вместо трёх', (async () => { const b = writeBatch(alice);
  b.set(doc(alice, 'postimages', 'pe3'), { uid: 'alice', image: 'data:image/png;base64,BB' });
  b.delete(doc(alice, 'postimages', 'pe3_2'));
  b.update(doc(alice, 'posts', 'pe3'), { body: 'y', images: 2, imageRatio: 1, editedAt: serverTimestamp() }); return b.commit(); })());
await no('правка: images = 1', updateDoc(doc(alice, 'posts', 'pe3'), { images: 1, editedAt: serverTimestamp() }));
await no('чужое фото не перезаписать', setDoc(doc(bob, 'postimages', 'pe3'), { uid: 'bob', image: 'x' }));
await ok('правка: убрать все фото', (async () => { const b = writeBatch(alice);
  b.delete(doc(alice, 'postimages', 'pe3')); b.delete(doc(alice, 'postimages', 'pe3_1'));
  b.update(doc(alice, 'posts', 'pe3'), { images: deleteField(), imageRatio: deleteField(), editedAt: serverTimestamp() }); return b.commit(); })());
await ok('после удаления поста фото чистит любой', (async () => { await deleteDoc(doc(alice, 'posts', 'pm3')); return deleteDoc(doc(bob, 'postimages', 'pm3_2')); })());

// Видео создаётся, заменяется и стирается в одном пакете с постом.
{
  const postId = 'post-video';
  const chunkSize = 716800;
  const video = { id: 'AAAAAAAAAAAAAAAAAAAA', type: 'video/mp4', size: 3145728, parts: 5 };
  const replacement = { ...video, id: 'BBBBBBBBBBBBBBBBBBBB', type: 'video/webm' };
  const postRef = db => doc(db, 'posts', postId);
  const chunkRef = (db, v, part) => doc(db, 'posts', postId, 'videos', v.id, 'chunks', String(part));
  const chunk = size => ({ data: Bytes.fromUint8Array(new Uint8Array(size)) });
  const createChunks = (batch, db, v, start = 0) => {
    for (let i = start; i < v.parts; i++) batch.set(chunkRef(db, v, i), chunk(Math.min(chunkSize, v.size - i * chunkSize)));
  };
  const deleteChunks = (batch, db, v, end = v.parts) => {
    for (let i = 0; i < end; i++) batch.delete(chunkRef(db, v, i));
  };
  const writePost = (b, v) => b.set(postRef(alice), {
    uid: 'alice', title: 'Видео', body: '', appId: '', score: 0, commentCount: 0,
    video: v, createdAt: serverTimestamp(),
  });
  let batch = writePost(writeBatch(alice), video);
  createChunks(batch, alice, video, 1);
  await no('видео без первой части', batch.commit());
  batch = writePost(writeBatch(alice), { ...video, type: 'text/html' });
  createChunks(batch, alice, video);
  await no('видео с неподдерживаемым MIME', batch.commit());
  batch = writePost(writeBatch(alice), video);
  createChunks(batch, alice, video);
  await ok('пост с видео максимального размера', batch.commit());
  await ok('видео видно гостю', getDoc(chunkRef(anon, video, 0)));
  await no('чужое видео нельзя изменить', setDoc(chunkRef(bob, video, 0), chunk(chunkSize)));
  await no('даже автор не может удалить часть опубликованного видео', deleteDoc(chunkRef(alice, video, 0)));
  batch = writeBatch(alice);
  batch.update(postRef(alice), { video: replacement, editedAt: serverTimestamp() });
  createChunks(batch, alice, replacement);
  deleteChunks(batch, alice, video);
  await ok('замена видео максимального размера', batch.commit());
  await no('гость не может получить старую версию', getDoc(chunkRef(anon, video, 0)));
  batch = writeBatch(alice);
  batch.update(postRef(alice), { video: deleteField(), editedAt: serverTimestamp() });
  deleteChunks(batch, alice, replacement, replacement.parts - 1);
  await no('нельзя оставить последнюю часть старого видео', batch.commit());
  batch = writeBatch(alice);
  batch.update(postRef(alice), { video: deleteField(), editedAt: serverTimestamp() });
  deleteChunks(batch, alice, replacement);
  await ok('автор убирает видео из поста', batch.commit());
  batch = writeBatch(alice);
  batch.update(postRef(alice), { video, editedAt: serverTimestamp() });
  createChunks(batch, alice, video);
  await ok('автор добавляет видео в существующий пост', batch.commit());
  await no('удаление поста отдельно от видео', deleteDoc(postRef(admin)));
  batch = writeBatch(admin);
  batch.delete(postRef(admin));
  deleteChunks(batch, admin, video);
  await ok('админ удаляет пост вместе с видео', batch.commit());
}

// Заявка и селфи
const sub = (db, id, uid, selfie = true, consent = true) => { const b = writeBatch(db);
  b.set(doc(db, 'submissions', id), { uid, status: 'pending', createdAt: serverTimestamp(), icon: '', name: 'App', desc: 'd', file: 'https://x.dev/a.exe', size: '', features: [], needs: [], site: '', repo: '', demo: '', review: 'https://youtu.be/dQw4w9WgXcQ', coauthors: ['bob'], selfiePublic: consent });
  if (selfie) b.set(doc(db, 'selfies', id), { uid, image: 'data:image/jpeg;base64,AA' }); return b.commit(); };
await no('заявка без селфи', sub(alice, 's0', 'alice', false));
await no('заявка без согласия', sub(alice, 's00', 'alice', true, false));
await ok('заявка с селфи', sub(alice, 's1', 'alice'));
const subCrop = (id, demoCrop) => { const b = writeBatch(alice); b.set(doc(alice, 'submissions', id), { uid: 'alice', status: 'pending', selfiePublic: true, createdAt: serverTimestamp(), name: 'A', desc: 'd', file: 'https://x.dev/a.exe', demoCrop }); b.set(doc(alice, 'selfies', id), { uid: 'alice', image: 'x' }); return b.commit(); };
await ok('заявка с кадром демо', subCrop('sc1', '30 40 1.5'));
await no('кадр демо длиннее 40', subCrop('sc2', 'x'.repeat(41)));
await no('файл не https', (() => { const b = writeBatch(alice); b.set(doc(alice, 'submissions', 's2'), { uid: 'alice', status: 'pending', selfiePublic: true, createdAt: serverTimestamp(), name: 'A', desc: 'd', file: 'http://x.dev/a.exe' }); b.set(doc(alice, 'selfies', 's2'), { uid: 'alice', image: 'x' }); return b.commit(); })());
await no('сразу approved', (() => { const b = writeBatch(alice); b.set(doc(alice, 'submissions', 's3'), { uid: 'alice', status: 'approved', selfiePublic: true, createdAt: serverTimestamp(), name: 'A', desc: 'd', file: 'https://x.dev/a.exe' }); b.set(doc(alice, 'selfies', 's3'), { uid: 'alice', image: 'x' }); return b.commit(); })());
await no('селфи чужому', getDoc(doc(bob, 'selfies', 's1')));
await no('селфи анониму', getDoc(doc(anon, 'selfies', 's1')));
await no('заявка чужому', getDoc(doc(bob, 'submissions', 's1')));
await ok('автор видит свои', getDocs(query(collection(alice, 'submissions'), where('uid', '==', 'alice'))));
await ok('админ видит селфи', getDoc(doc(admin, 'selfies', 's1')));
await ok('админ видит все заявки', getDocs(collection(admin, 'submissions')));
await no('автор сам себя одобряет', updateDoc(doc(alice, 'submissions', 's1'), { status: 'approved' }));
await no('автор пишет в каталог', setDoc(doc(alice, 'apps', 's1'), { name: 'x', community: true }));
{ const b = writeBatch(admin); b.set(doc(admin, 'apps', 's1'), { name: 'App', community: true, authorUid: 'alice' }); b.update(doc(admin, 'submissions', 's1'), { status: 'approved', reason: '' });
  await ok('админ одобряет', b.commit()); }
await ok('автор меняет описание своей программы', updateDoc(doc(alice, 'apps', 's1'), { desc: 'новое', demoCrop: '50 50 1.2', file: 'https://x.dev/b.exe' }));
await no('автор меняет автора', updateDoc(doc(alice, 'apps', 's1'), { authorUid: 'bob' }));
await no('автор снимает «сообщество»', updateDoc(doc(alice, 'apps', 's1'), { community: false }));
await no('автор добавляет служебное поле', updateDoc(doc(alice, 'apps', 's1'), { silent: '/x' }));
await no('автор ставит файл не https', updateDoc(doc(alice, 'apps', 's1'), { file: 'http://x.dev/a.exe' }));
await no('автор удаляет программу', deleteDoc(doc(alice, 'apps', 's1')));
await no('чужой меняет программу', updateDoc(doc(bob, 'apps', 's1'), { desc: 'x' }));
await ok('автор загружает демо файлом', setDoc(doc(alice, 'demos', 's1'), { uid: 'alice', image: 'data:image/gif;base64,AA' }));
await ok('и меняет его', setDoc(doc(alice, 'demos', 's1'), { uid: 'alice', image: 'data:image/png;base64,AA' }));
await no('чужой не трогает демо', setDoc(doc(bob, 'demos', 's1'), { uid: 'bob', image: 'data:image/png;base64,AA' }));
await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'apps', 's1'), { coauthors: ['bob'] }));
await ok('соавтор меняет описание', updateDoc(doc(bob, 'apps', 's1'), { desc: 'от соавтора' }));
await no('соавтор убирает себя и автора', updateDoc(doc(bob, 'apps', 's1'), { coauthors: [] }));
await ok('после одобрения селфи видно анониму', getDoc(doc(anon, 'selfies', 's1')));
await ok('и другому пользователю', getDoc(doc(bob, 'selfies', 's1')));
const note = (db, from, to, type, appId, id = 'n' + n) => setDoc(doc(db, 'notifications', id), { to, from, fromName: 'A', type, appId, commentId: 's1', text: 'App', createdAt: serverTimestamp(), read: false });
await ok('админ шлёт решение', note(admin, 'adm', 'alice', 'mod', 's1'));
// сервер рассылки на телефоны читает уведомление от имени отправителя
await ok('уведомление для проверки чтения', note(admin, 'adm', 'alice', 'mod', 's1', 'push1'));
await ok('отправитель читает своё уведомление', getDoc(doc(admin, 'notifications', 'push1')));
await ok('адресат читает уведомление', getDoc(doc(alice, 'notifications', 'push1')));
await no('посторонний не читает чужое уведомление', getDoc(doc(bob, 'notifications', 'push1')));
await no('обычный не шлёт решение', note(bob, 'bob', 'alice', 'mod', 's1'));
await ok('автор удаляет заявку и селфи', (() => { const b = writeBatch(alice); b.delete(doc(alice, 'submissions', 's1')); b.delete(doc(alice, 'selfies', 's1')); return b.commit(); })());
await no('удалённое селфи больше не читается', getDoc(doc(anon, 'selfies', 's1')));

// Кто зарегистрировался
const acc = (db, uid, email, provider) => setDoc(doc(db, 'accounts', uid), { email, provider, created: 'Sat, 07 Nov 2026 00:00:00 GMT', lastSeen: serverTimestamp() });
await ok('пишу о себе', acc(alice, 'alice', 'alice@t.dev', 'password'));
await ok('повторный вход', acc(alice, 'alice', 'alice@t.dev', 'password'));
await no('чужая почта', acc(bob, 'bob', 'alice@t.dev', 'password'));
await no('пишу за другого', acc(bob, 'alice', 'bob@t.dev', 'password'));
await no('список почт обычному', getDocs(collection(bob, 'accounts')));
await no('почта анониму', getDoc(doc(anon, 'accounts', 'alice')));
await ok('список почт админу', getDocs(collection(admin, 'accounts')));

// @everyone
const cast = (db, uid, id) => { const b = writeBatch(db);
  b.set(doc(db, 'posts', id), { uid, title: '@everyone', body: '', appId: '', score: 1, commentCount: 0, createdAt: serverTimestamp() });
  b.set(doc(db, 'votes', `p_${id}_${uid}`), { uid, kind: 'p', target: id, v: 1 });
  b.set(doc(db, 'broadcasts', id), { from: uid, fromName: 'A', title: 't', createdAt: serverTimestamp() }); return b.commit(); };
await ok('админ тегает всех', cast(admin, 'adm', 'b1'));
await no('обычный не тегает всех', cast(bob, 'bob', 'b2'));
await ok('все читают', getDocs(collection(anon, 'broadcasts')));

// Приватность: кто может писать
const say = (db, from, text = 'hi') => { const b = writeBatch(db);
  b.set(doc(db, 'chats', 'alice_bob'), { members: ['alice', 'bob'], lastText: text, lastFrom: from, lastAt: serverTimestamp(), seen: {} }, { merge: true });
  b.set(doc(collection(db, 'chats', 'alice_bob', 'msgs')), { from, text, createdAt: serverTimestamp() }); return b.commit(); };
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'usernames', 'bob'), { uid: 'bob' }));
await no('неверное значение приватности', updateDoc(doc(bob, 'profiles', 'bob'), { dm: 'friends' }));
await ok('bob закрыл сообщения', updateDoc(doc(bob, 'profiles', 'bob'), { dm: 'none', groups: 'mutual' }));
await no('alice не пишет тому, кто закрыл сообщения', say(alice, 'alice'));
await ok('bob пишет alice: у неё открыто', say(bob, 'bob'));
await ok('bob: только взаимные', updateDoc(doc(bob, 'profiles', 'bob'), { dm: 'mutual' }));
await no('без взаимной подписки нельзя', say(alice, 'alice'));
await ok('alice подписалась', setDoc(doc(alice, 'follows', 'alice_bob'), { from: 'alice', to: 'bob', createdAt: serverTimestamp() }));
await no('подписка в одну сторону — ещё нельзя', say(alice, 'alice'));
await ok('bob подписался', setDoc(doc(bob, 'follows', 'bob_alice'), { from: 'bob', to: 'alice', createdAt: serverTimestamp() }));
await ok('взаимные — можно', say(alice, 'alice'));
await ok('bob открыл сообщения', updateDoc(doc(bob, 'profiles', 'bob'), { dm: 'all' }));

// Правка и удаление своих сообщений
{ const mine = doc(collection(alice, 'chats', 'alice_bob', 'msgs'));
  await ok('сообщение для правки', (() => { const b = writeBatch(alice);
    b.update(doc(alice, 'chats', 'alice_bob'), { lastText: 'было', lastFrom: 'alice', lastAt: serverTimestamp() });
    b.set(mine, { from: 'alice', text: 'было', createdAt: serverTimestamp() }); return b.commit(); })());
  await ok('автор правит текст', updateDoc(mine, { text: 'стало', edited: serverTimestamp() }));
  await no('без отметки времени правки нельзя', updateDoc(mine, { text: 'ещё' }));
  await no('пустой текст нельзя', updateDoc(mine, { text: '', edited: serverTimestamp() }));
  await no('автора не подменить', updateDoc(mine, { from: 'bob', edited: serverTimestamp() }));
  await no('собеседник не правит чужое', updateDoc(doc(bob, 'chats', 'alice_bob', 'msgs', mine.id), { text: 'хак', edited: serverTimestamp() }));
  await no('собеседник не удаляет чужое', deleteDoc(doc(bob, 'chats', 'alice_bob', 'msgs', mine.id)));
  await ok('автор удаляет своё', deleteDoc(mine)); }
await ok('автор удаляет своё фото', deleteDoc(doc(alice, 'chats', 'alice_bob', 'media', 'm1')));

// Упоминания: уведомление только если @имя правда есть в моём комментарии или посте
await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  await setDoc(doc(db, 'posts', 'pmn'), { uid: 'alice', title: 'привет @bob', body: '', appId: '', score: 0, commentCount: 1, createdAt: new Date() });
  await setDoc(doc(db, 'tcomments', 'cmn'), { postId: 'pmn', parentId: '', uid: 'alice', body: 'смотри, @bob!', score: 0, deleted: false, createdAt: new Date() });
  await setDoc(doc(db, 'tcomments', 'cmx'), { postId: 'pmn', parentId: '', uid: 'alice', body: 'про @bobby', score: 0, deleted: false, createdAt: new Date() });
});
const mention = (db, id, commentId, appId, to = 'bob') => setDoc(doc(db, 'notifications', id), { to, from: 'alice', fromName: 'a', type: 'mention', appId, commentId, text: 'x', createdAt: serverTimestamp(), read: false });
await ok('упоминание в комментарии', mention(alice, 'mention_cmn_bob', 'cmn', 'pmn'));
await ok('упоминание в посте', mention(alice, 'mention_pmn_bob', '', 'pmn'));
await no('@bobby — не @bob', mention(alice, 'mention_cmx_bob', 'cmx', 'pmn'));
await no('чужой id не подходит', mention(alice, 'spam1', 'cmn', 'pmn'));

// Модераторы и ограничения
await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  await setDoc(doc(db, 'profiles', 'carol'), { username: 'carol', name: 'carol', photo: '', bio: '', createdAt: new Date() });
  await setDoc(doc(db, 'accounts', 'adm'), { email: ADMIN, provider: 'google.com', created: '', lastSeen: new Date() });
  await setDoc(doc(db, 'posts', 'pm'), { uid: 'alice', title: 't', body: '', appId: '', score: 0, commentCount: 0, createdAt: new Date() });
});
const carol = as('carol');
const ban = (db, uid, until = null) => setDoc(doc(db, 'bans', uid), { until, reason: 'спам', by: db === admin ? 'adm' : 'bob', at: serverTimestamp() });
await no('обычный не назначает модератора', setDoc(doc(alice, 'mods', 'bob'), { by: 'alice', at: serverTimestamp() }));
await ok('админ назначает модератора', setDoc(doc(admin, 'mods', 'bob'), { by: 'adm', at: serverTimestamp() }));
await no('модератор не назначает модераторов', setDoc(doc(bob, 'mods', 'carol'), { by: 'bob', at: serverTimestamp() }));
await no('обычный не банит', ban(alice, 'carol'));
await no('модератор не банит себя', ban(bob, 'bob'));
await no('модератор не банит админа', ban(bob, 'adm'));
await ok('модератор отстраняет на день', ban(bob, 'carol', new Date(Date.now() + 864e5)));
await no('отстранённый не пишет пост', setDoc(doc(carol, 'posts', 'pc'), { uid: 'carol', title: 'x', body: '', appId: '', score: 0, commentCount: 0, createdAt: serverTimestamp() }));
await no('отстранённый не подписывается', setDoc(doc(carol, 'follows', 'carol_alice'), { from: 'carol', to: 'alice', createdAt: serverTimestamp() }));
await no('отстранённый не пишет в личку', setDoc(doc(carol, 'chats', 'alice_carol'), { members: ['alice', 'carol'], lastText: 'x', lastFrom: 'carol', lastAt: serverTimestamp(), seen: {} }));
await ok('модератор снимает ограничение', deleteDoc(doc(bob, 'bans', 'carol')));
await ok('снятое — снова пишет пост', setDoc(doc(carol, 'posts', 'pc'), { uid: 'carol', title: 'x', body: '', appId: '', score: 0, commentCount: 0, createdAt: serverTimestamp() }));
await ok('истёкшее отстранение не мешает', ban(bob, 'carol', new Date(Date.now() - 1000)));
await ok('после срока подписывается', setDoc(doc(carol, 'follows', 'carol_alice'), { from: 'carol', to: 'alice', createdAt: serverTimestamp() }));
await ok('админ банит навсегда', ban(admin, 'carol'));
await no('забаненный не пишет пост', setDoc(doc(carol, 'posts', 'pc2'), { uid: 'carol', title: 'x', body: '', appId: '', score: 0, commentCount: 0, createdAt: serverTimestamp() }));
await ok('модератор удаляет чужой пост', deleteDoc(doc(bob, 'posts', 'pm')));
await no('модератор не трогает другого модератора', (async () => { await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'mods', 'alice'), { by: 'adm', at: new Date() })); return ban(bob, 'alice'); })());
await ok('админ банит модератора', ban(admin, 'alice'));
await ok('админ снимает модератора', deleteDoc(doc(admin, 'mods', 'bob')));
await no('бывший модератор больше не банит', ban(bob, 'carol'));

await ok('админ снимает бан перед следующими тестами', deleteDoc(doc(admin, 'bans', 'alice')));

// День рождения в users/<uid>: видит и меняет только владелец.
await ok('свой день рождения', setDoc(doc(alice, 'users', 'alice'), { birthday: '2001-11-10' }, { merge: true }));
await ok('день рождения без года', setDoc(doc(alice, 'users', 'alice'), { birthday: '11-10' }, { merge: true }));
await ok('убрать день рождения', setDoc(doc(alice, 'users', 'alice'), { birthday: '' }, { merge: true }));
await ok('обращение в поздравлении', setDoc(doc(alice, 'users', 'alice'), { bdayName: 'Логика' }, { merge: true }));
await no('слишком длинное обращение', setDoc(doc(alice, 'users', 'alice'), { bdayName: 'x'.repeat(41) }, { merge: true }));
await ok('отметка прочитанных @everyone', setDoc(doc(alice, 'users', 'alice'), { seenBroadcasts: 1763300000000 }, { merge: true }));
await no('отметка @everyone не числом', setDoc(doc(alice, 'users', 'alice'), { seenBroadcasts: 'вчера' }, { merge: true }));
await no('кривая дата',setDoc(doc(alice, 'users', 'alice'), { birthday: '10 ноября' }, { merge: true }));
await no('чужой день рождения не прочитать', getDoc(doc(bob, 'users', 'alice')));
await no('чужой день рождения не записать', setDoc(doc(bob, 'users', 'alice'), { birthday: '2001-01-01' }, { merge: true }));

// Открытый день рождения в публичном профиле: только ММ-ДД.
await ok('открыть день рождения', updateDoc(doc(alice, 'profiles', 'alice'), { birthday: '11-10' }));
await ok('публичный день рождения видят все', getDoc(doc(anon, 'profiles', 'alice')));
await no('год в публичном профиле', updateDoc(doc(alice, 'profiles', 'alice'), { birthday: '2001-11-10' }));
await ok('скрыть день рождения', updateDoc(doc(alice, 'profiles', 'alice'), { birthday: deleteField() }));
await no('чужой публичный день рождения', updateDoc(doc(bob, 'profiles', 'alice'), { birthday: '01-01' }));

// Лайки программ: свой голос a_<программа>_<uid> и счётчик applikes/<программа> меняются вместе.
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'apps', 'va'), { name: 'V', community: true }));
const like = (db, uid, v, d, app = 'va') => { const b = writeBatch(db);
  b.set(doc(db, 'votes', `a_${app}_${uid}`), { uid, kind: 'a', target: app, v });
  b.set(doc(db, 'applikes', app), { n: increment(d) }, { merge: true }); return b.commit(); };
await ok('лайк программы', like(alice, 'alice', 1, 1));
await no('лайк дважды накручивает', like(alice, 'alice', 1, 1));
await no('голос -2', like(bob, 'bob', -2, -2));
await ok('дизлайк программы', like(bob, 'bob', -1, -1));
await no('счётчик без голоса', setDoc(doc(bob, 'applikes', 'va'), { n: 5 }));
await no('лайк несуществующей программы', like(bob, 'bob', 1, 1, 'nope'));
await ok('дизлайк → лайк', like(bob, 'bob', 1, 2));
await ok('снять лайк', like(alice, 'alice', 0, -1));
await ok('счётчик читают все', getDoc(doc(anon, 'applikes', 'va')));
await env.withSecurityRulesDisabled(async c => assert.equal((await getDoc(doc(c.firestore(), 'applikes', 'va'))).data().n, 1));

// Сообщение автору программы, можно со скриншотом
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'apps', 'rp'), { name: 'R', community: true, authorUid: 'alice' }));
const report = (extra = {}) => setDoc(doc(collection(bob, 'messages')), { to: 'alice', from: 'bob', fromName: 'bob', fromEmail: 'bob@t.dev', type: 'bug', appId: 'rp', appName: 'R', text: 'x', createdAt: serverTimestamp(), read: false, ...extra });
await ok('сообщение автору', report());
await ok('сообщение со скриншотом', report({ image: 'data:image/jpeg;base64,AAAA' }));
await no('скриншот больше 800 КБ', report({ image: 'x'.repeat(800001) }));
await no('скриншот не строкой', report({ image: 5 }));

// Скачивание считается один раз на человека: +1 только вместе с новой отметкой dlby
const dl = (db, app, who) => { const b = writeBatch(db); const mark = `${app}_${who}`;
  b.set(doc(db, 'dlby', mark), { app, who, at: serverTimestamp() });
  b.set(doc(db, 'downloads', app), { n: increment(1), last: mark }, { merge: true });
  return b.commit(); };
await ok('первое скачивание вошедшего', dl(bob, 'dlapp', 'bob'));
await no('второе скачивание того же человека', dl(bob, 'dlapp', 'bob'));
await ok('первое скачивание без входа', dl(anon, 'dlapp', 'd_0123456789abcdef0123'));
await no('без входа повторно', dl(anon, 'dlapp', 'd_0123456789abcdef0123'));
await no('отметка за чужой аккаунт', dl(bob, 'dlapp', 'alice'));
await no('+1 без отметки', setDoc(doc(bob, 'downloads', 'dlapp'), { n: increment(1) }, { merge: true }));
await no('+1 со старой отметкой', setDoc(doc(bob, 'downloads', 'dlapp'), { n: increment(1), last: 'dlapp_bob' }, { merge: true }));
await no('отметку не прочитать', getDoc(doc(bob, 'dlby', 'dlapp_bob')));
await ok('админ выставляет число', setDoc(doc(admin, 'downloads', 'dlapp'), { n: 5 }));
await env.withSecurityRulesDisabled(async c => assert.equal((await getDoc(doc(c.firestore(), 'downloads', 'dlapp'))).data().n, 5));

// Стили нарезки Яйцереза
const cstyle = (db, id, uid, extra = {}) => setDoc(doc(db, 'cutstyles', id), { uid, name: uid, title: 'Быстрый', desc: '', style: { pause: 0.1, cut_words: ['э'] }, likedBy: [uid], createdAt: serverTimestamp(), ...extra });
await ok('стиль со своим лайком', cstyle(alice, 'cs1', 'alice'));
await ok('стиль читает и гость', getDoc(doc(anon, 'cutstyles', 'cs1')));
await ok('список стилей гостю', getDocs(collection(anon, 'cutstyles')));
await no('стиль без входа', cstyle(anon, 'cs2', 'alice'));
await no('стиль от чужого имени', cstyle(bob, 'cs3', 'alice'));
await no('стиль без названия', cstyle(alice, 'cs4', 'alice', { title: '' }));
await no('стиль с чужими лайками', cstyle(alice, 'cs5', 'alice', { likedBy: ['alice', 'bob'] }));
await no('стиль с лишним полем', cstyle(alice, 'cs6', 'alice', { official: true }));
await no('стиль не картой', cstyle(alice, 'cs7', 'alice', { style: 'pause=0' }));
await no('стиль с датой из прошлого', cstyle(alice, 'cs8', 'alice', { createdAt: new Date(0) }));
await no('слишком много слов', cstyle(alice, 'cs9', 'alice', { style: { cut_words: Array.from({ length: 101 }, (_, i) => `w${i}`) } }));
await ok('лайк чужого стиля', updateDoc(doc(bob, 'cutstyles', 'cs1'), { likedBy: arrayUnion('bob') }));
await no('лайк за другого', updateDoc(doc(bob, 'cutstyles', 'cs1'), { likedBy: arrayRemove('alice') }));
await no('правка чужого стиля', updateDoc(doc(bob, 'cutstyles', 'cs1'), { title: 'мой' }));
await ok('снять свой лайк', updateDoc(doc(bob, 'cutstyles', 'cs1'), { likedBy: arrayRemove('bob') }));
await no('удалить чужой стиль', deleteDoc(doc(bob, 'cutstyles', 'cs1')));
await ok('удалить свой стиль', deleteDoc(doc(alice, 'cutstyles', 'cs1')));
await ok('ещё стиль', cstyle(alice, 'cs10', 'alice', { likedBy: [] }));
await ok('админ удаляет любой стиль', deleteDoc(doc(admin, 'cutstyles', 'cs10')));

// Премиум: выдаёт только админ, оформление — только с премом
const prem = (db, uid, until = null) => updateDoc(doc(db, 'profiles', uid), { premium: { until, by: 'adm', at: serverTimestamp() } });
await no('сам себе прем', updateDoc(doc(bob, 'profiles', 'bob'), { premium: { until: null, by: 'bob', at: serverTimestamp() } }));
await no('без према цвет ника', updateDoc(doc(bob, 'profiles', 'bob'), { nameColor: 'gold' }));
await no('без према рамка', updateDoc(doc(bob, 'profiles', 'bob'), { frame: 'shell' }));
await no('без према стиль', updateDoc(doc(bob, 'profiles', 'bob'), { skin: 'aero' }));
await no('без према тема', updateDoc(doc(bob, 'profiles', 'bob'), { theme: '#7a3b52', pattern: '🦇' }));
await ok('админ выдаёт прем навсегда', prem(admin, 'bob'));
await no('админ не трогает остальное', updateDoc(doc(admin, 'profiles', 'bob'), { premium: { until: null, by: 'adm', at: serverTimestamp() }, bio: 'x' }));
await no('прем от чужого имени', updateDoc(doc(admin, 'profiles', 'bob'), { premium: { until: null, by: 'alice', at: serverTimestamp() } }));
await ok('с премом цвет, рамка и статус', updateDoc(doc(bob, 'profiles', 'bob'), { nameColor: 'gold', frame: 'shell', status: 'egg07' }));
await ok('с премом тема профиля', updateDoc(doc(bob, 'profiles', 'bob'), { theme: '#7a3b52', pattern: '🦇' }));
await ok('с премом стиль профиля', updateDoc(doc(bob, 'profiles', 'bob'), { skin: 'win95' }));
await ok('старый стиль «под водой» не блокирует профиль', updateDoc(doc(bob, 'profiles', 'bob'), { skin: 'ocean', frame: 'ocean' }));
await ok('стиль и рамка «подводный городок»', updateDoc(doc(bob, 'profiles', 'bob'), { skin: 'town', frame: 'town' }));
await no('неизвестный стиль', updateDoc(doc(bob, 'profiles', 'bob'), { skin: 'xp' }));
await no('тема не hex', updateDoc(doc(bob, 'profiles', 'bob'), { theme: 'url(x)' }));
await no('узор длиннее 16', updateDoc(doc(bob, 'profiles', 'bob'), { pattern: 'x'.repeat(17) }));
await ok('с премом рамка в стиле', updateDoc(doc(bob, 'profiles', 'bob'), { frame: 'neon' }));
await no('неизвестная рамка', updateDoc(doc(bob, 'profiles', 'bob'), { frame: 'rainbow' }));
await no('человек не снимает себе срок', updateDoc(doc(bob, 'profiles', 'bob'), { premium: deleteField() }));
await ok('уведомление о преме от админа', setDoc(doc(admin, 'notifications', 'pr1'), { to: 'bob', from: 'adm', fromName: 'a', type: 'premium', appId: '', commentId: '', text: '', createdAt: serverTimestamp(), read: false }));
await no('уведомление о преме не от админа', setDoc(doc(alice, 'notifications', 'pr2'), { to: 'bob', from: 'alice', fromName: 'a', type: 'premium', appId: '', commentId: '', text: '', createdAt: serverTimestamp(), read: false }));
await ok('админ выдаёт на срок', prem(admin, 'bob', new Date(Date.now() + 864e5)));
await ok('админ снимает прем', updateDoc(doc(admin, 'profiles', 'bob'), { premium: deleteField() }));
await ok('после према профиль сохраняется', updateDoc(doc(bob, 'profiles', 'bob'), { bio: 'после' }));
await no('после према новое оформление нельзя', updateDoc(doc(bob, 'profiles', 'bob'), { nameColor: 'mint' }));
await ok('после према оформление можно убрать', updateDoc(doc(bob, 'profiles', 'bob'), { nameColor: '', frame: deleteField() }));
await ok('прем истёк', prem(admin, 'alice', new Date(Date.now() - 1000)));
await ok('админ вписывает реквизиты', setDoc(doc(admin, 'site', 'seller'), { name: 'Иванов Иван Иванович', inn: '123456789012', email: 'a@b.ru', phone: '+7 900 000-00-00' }));
await ok('реквизиты видят все', getDoc(doc(anon, 'site', 'seller')));
await no('не админ не меняет реквизиты', setDoc(doc(alice, 'site', 'seller'), { name: 'x', inn: '', email: '', phone: '' }));
await no('ИНН не из 12 цифр', setDoc(doc(admin, 'site', 'seller'), { name: 'x', inn: '1234', email: '', phone: '' }));
await no('лишнее поле', setDoc(doc(admin, 'site', 'seller'), { name: 'x', inn: '', email: '', phone: '', bank: '1' }));
await no('другой документ site', setDoc(doc(admin, 'site', 'other'), { name: 'x' }));
// Отложенное: только с премом, в будущем и не дальше месяца, сообщение — только в свой чат
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'chats', 'alice_bob'), { members: ['alice', 'bob'], lastText: '', lastFrom: 'alice', lastAt: new Date(), seen: {} }));
const later = (db, uid, extra, at = new Date(Date.now() + 3600e3)) => setDoc(doc(db, 'scheduled', `s${n}`), { uid, at, createdAt: serverTimestamp(), ...extra });
await prem(admin, 'bob');
await ok('отложенное сообщение с премом', later(bob, 'bob', { kind: 'msg', chatId: 'alice_bob', text: 'утром' }));
await ok('отложенный пост с премом', later(bob, 'bob', { kind: 'post', title: 'Пост', body: '', appId: '' }));
await no('без према нельзя', later(alice, 'alice', { kind: 'msg', chatId: 'alice_bob', text: 'x' }));
await no('в прошлое нельзя', later(bob, 'bob', { kind: 'msg', chatId: 'alice_bob', text: 'x' }, new Date(Date.now() - 1000)));
await no('дальше месяца нельзя', later(bob, 'bob', { kind: 'msg', chatId: 'alice_bob', text: 'x' }, new Date(Date.now() + 40 * 864e5)));
await no('в чужой чат нельзя', later(bob, 'bob', { kind: 'msg', chatId: 'alice_carol', text: 'x' }));
await no('от чужого имени нельзя', later(bob, 'alice', { kind: 'post', title: 'x', body: '', appId: '' }));
await ok('свои отложенные видно', getDocs(query(collection(bob, 'scheduled'), where('uid', '==', 'bob'))));
await no('чужие не видно', getDocs(query(collection(alice, 'scheduled'), where('uid', '==', 'bob'))));
// Реакции и лимиты
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'chats', 'alice_bob', 'msgs', 'm1'), { from: 'alice', text: 'hi', createdAt: new Date() }));
await ok('реакция на сообщение', updateDoc(doc(alice, 'chats', 'alice_bob', 'msgs', 'm1'), { 'reactions.alice': '🔥' }));
await no('реакция за другого', updateDoc(doc(alice, 'chats', 'alice_bob', 'msgs', 'm1'), { 'reactions.bob': '🔥' }));
await no('стикер-яйцо без према', updateDoc(doc(alice, 'chats', 'alice_bob', 'msgs', 'm1'), { 'reactions.alice': 'egg05' }));
await ok('стикер-яйцо с премом', updateDoc(doc(bob, 'chats', 'alice_bob', 'msgs', 'm1'), { 'reactions.bob': 'egg05' }));
await ok('снять реакцию', updateDoc(doc(alice, 'chats', 'alice_bob', 'msgs', 'm1'), { 'reactions.alice': deleteField() }));
const msg = (db, uid, text) => setDoc(doc(db, 'chats', 'alice_bob', 'msgs', `t${n}`), { from: uid, text, createdAt: serverTimestamp() });
await ok('ответ на сообщение', setDoc(doc(alice, 'chats', 'alice_bob', 'msgs', 'r1'), { from: 'alice', text: 'да', createdAt: serverTimestamp(), reply: { id: 'm1', from: 'alice', text: 'hi' } }));
await no('ответ с лишним полем', setDoc(doc(alice, 'chats', 'alice_bob', 'msgs', 'r2'), { from: 'alice', text: 'да', createdAt: serverTimestamp(), reply: { id: 'm1', from: 'alice', text: 'hi', x: 1 } }));
await no('3000 символов без према', msg(alice, 'alice', 'я'.repeat(3000)));
await ok('3000 символов с премом', msg(bob, 'bob', 'я'.repeat(3000)));
await updateDoc(doc(bob, 'profiles', 'bob'), { nameColor: '#12abEF' });
await no('цвет ника не hex', updateDoc(doc(bob, 'profiles', 'bob'), { nameColor: 'red; x' }));
await no('с истёкшим премом рамку нельзя', updateDoc(doc(alice, 'profiles', 'alice'), { frame: 'shell' }));

{
  const path = (db, id) => doc(db, 'chats', 'alice_bob', 'msgs', id);
  const rec = { from: 'alice', text: 'Forwarded copy', createdAt: serverTimestamp() };
  await ok('forward accepts only a neutral true marker', setDoc(path(alice, 'forward-good'), { ...rec, forwarded: true }));
  await no('forward marker rejects false', setDoc(path(alice, 'forward-false'), { ...rec, forwarded: false }));
  await no('forward marker rejects string', setDoc(path(alice, 'forward-string'), { ...rec, forwarded: 'true' }));
  await no('forward marker rejects embedded provenance', setDoc(path(alice, 'forward-map'), { ...rec, forwarded: { room: 'secret' } }));
  await no('forward cannot attach source identity or path', setDoc(path(alice, 'forward-extra'), { ...rec, forwarded: true, sourceRoom: 'secret' }));
  await no('forward marker cannot be forged via edit', updateDoc(path(alice, 'forward-good'), { forwarded: deleteField(), text: 'edit', edited: serverTimestamp() }));
  await no('outsider cannot send a forwarded message', setDoc(path(admin, 'forward-outsider'), { ...rec, from: 'adm', forwarded: true }));
  await no('forward cannot exceed basic text limit', setDoc(path(alice, 'forward-limit'), { ...rec, text: 'x'.repeat(2001), forwarded: true }));
  await ok('forwarded text remains editable by sender', updateDoc(path(alice, 'forward-good'), { text: 'edit', edited: serverTimestamp() }));
}

{
  const path = (db, id) => doc(db, 'chats', 'alice_bob', 'msgs', id);
  const wave = '0123456789'.repeat(3) + '012345';
  const audio = (id, value, extra = {}) => {
    const b = writeBatch(alice);
    b.set(doc(alice, 'chats', 'alice_bob', 'media', id), { from:'alice', data:'data:audio/webm;base64,AAAA' });
    b.set(path(alice, id), { from:'alice', text:'', media:'voice', secs:2, parts:1, createdAt:serverTimestamp(), wave:value, ...extra });
    return b.commit();
  };
  await ok('voice waveform accepts exactly 36 digits', audio('wave-good', wave));
  await ok('forwarded voice preserves waveform', audio('wave-forward', wave, { forwarded:true }));
  await no('voice waveform rejects 35 digits', audio('wave-short', wave.slice(1)));
  await no('voice waveform rejects 37 digits', audio('wave-long', wave + '1'));
  await no('voice waveform rejects non-digits', audio('wave-bad', 'x'.repeat(36)));
  await no('voice waveform rejects arrays', audio('wave-array', Array(36).fill(2)));
  await no('text must not include waveform', setDoc(path(alice,'wave-text'), { from:'alice', text:'hello', wave, createdAt:serverTimestamp() }));
  await no('images must not include waveform', audio('wave-image', wave, { media:'image' }));
  await no('cannot change waveform after sending', updateDoc(path(alice,'wave-good'), { wave:'9'.repeat(36) }));
  await no('outside user cannot read voice waveform', getDoc(path(admin,'wave-good')));
  await ok('other member can read voice waveform', getDoc(path(bob,'wave-good')));
}
const songToken = 'a'.repeat(32);
const songInfo = { title:'Favourite', version:songToken, bytes:5242880, parts:8 };
const partRef = (db, uid, n) => doc(db, 'profileTracks', uid, 'chunks', String(n));
const songData = (size, version=songToken) => ({ version, data: Bytes.fromUint8Array(new Uint8Array(size)) });
await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  await setDoc(doc(db,'profiles','songowner'),{username:'songowner',createdAt:new Date(),premium:{until:null}});
  await setDoc(doc(db,'usernames','songowner'),{uid:'songowner'});
  await setDoc(doc(db,'profiles','songfree'),{username:'songfree',createdAt:new Date()});
  await setDoc(doc(db,'usernames','songfree'),{uid:'songfree'});
});
const songowner=as('songowner'), songfree=as('songfree');
const songProfile = doc(songowner,'profiles','songowner');
await no('non-Prime cannot set profile song', updateDoc(doc(songfree,'profiles','songfree'),{song:songInfo}));
await no('foreign account cannot change track', setDoc(partRef(songfree,'songowner',0),songData(655360)));
await no('unpublished anonymous track cannot be read', getDoc(partRef(anon,'songowner',0)));
await no('part cannot be written without matching published metadata',setDoc(partRef(songowner,'songowner',0),songData(655360)));
await no('metadata outside the size limit is refused',updateDoc(songProfile,{song:{...songInfo,bytes:5242881}}));
await no('metadata with wrong part count is refused',updateDoc(songProfile,{song:{...songInfo,parts:7}}));
const songBatch = writeBatch(songowner);
songBatch.update(songProfile,{song:songInfo});
for(let i=0;i<8;i++) songBatch.set(partRef(songowner,'songowner',i),songData(655360));
await ok('Prime can publish a 5 MiB track in a single batch',songBatch.commit());
await ok('owner can attach a small JPEG cover',updateDoc(songProfile,{song:{...songInfo,cover:'data:image/jpeg;base64,/9j/2Q=='}}));
await no('remote image URL cannot be used as a cover',updateDoc(songProfile,{song:{...songInfo,cover:'https://example.test/cover.jpg'}}));
await no('track cover above its bound is refused',updateDoc(songProfile,{song:{...songInfo,cover:'data:image/jpeg;base64,'+'A'.repeat(18000)}}));
await ok('anonymous visitor can read a published track slot',getDoc(partRef(anon,'songowner',7)));
await no('track chunks cannot be enumerated',getDocs(collection(anon,'profileTracks','songowner','chunks')));
await no('wrong track revision cannot overwrite live slot',setDoc(partRef(songowner,'songowner',0),songData(655360,'b'.repeat(32))));
await no('wrong part size cannot overwrite live slot',setDoc(partRef(songowner,'songowner',0),songData(1)));
await no('ninth chunk cannot be written',setDoc(partRef(songowner,'songowner',8),songData(655360)));
await no('another account cannot delete owner track slot',deleteDoc(partRef(songfree,'songowner',0)));
await env.withSecurityRulesDisabled(async c=>updateDoc(doc(c.firestore(),'profiles','songowner'),{premium:{until:new Date(1)}}));
await no('expired Prime is not publicly playable',getDoc(partRef(anon,'songowner',0)));
await ok('owner can remove song metadata after Prime expires',updateDoc(songProfile,{song:deleteField()}));
await ok('owner can remove its chunk after Prime expires',deleteDoc(partRef(songowner,'songowner',0)));
await env.cleanup();
assert.ok(n > 30);
console.log(`\nвсе проверки прошли: ${n}`);
