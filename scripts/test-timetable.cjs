// Focused, in-memory checks for timetable parsing, persistence and reminder reconciliation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
const sql = new DatabaseSync(':memory:');
const db = {
  execAsync: async statement => sql.exec(statement),
  runAsync: async (statement, ...args) => sql.prepare(statement).run(...args),
  getFirstAsync: async (statement, ...args) => sql.prepare(statement).get(...args) ?? null,
  getAllAsync: async (statement, ...args) => sql.prepare(statement).all(...args),
  withExclusiveTransactionAsync: async fn => { sql.exec('BEGIN'); try { await fn(db); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; } },
};
let uuid = 0, granted = false, failSchedule = false, failCancel = false, notifications = [], httpResponse, lastRequest;
class FakeFormData { constructor() { this.fields = []; } append(...args) { this.fields.push(args); } }
class FakeXHR { open(method, url) { this.method = method; this.url = url; } send(body) { lastRequest = { method: this.method, url: this.url, body, timeout: this.timeout }; this.status = httpResponse.status; this.responseText = JSON.stringify(httpResponse.body); this.onload(); } }
const platform = { OS: 'android' };
const notify = {
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DATE: 'date' },
  getAllScheduledNotificationsAsync: async () => notifications,
  cancelScheduledNotificationAsync: async id => { if (failCancel) throw Error('simulated cancellation failure'); notifications = notifications.filter(n => n.identifier !== id); },
  setNotificationChannelAsync: async () => {},
  getPermissionsAsync: async () => ({ granted }), requestPermissionsAsync: async () => ({ granted }),
  scheduleNotificationAsync: async request => { if (failSchedule) throw Error('simulated scheduling failure'); notifications.push({ identifier: request.identifier, content: request.content, trigger: request.trigger }); return request.identifier; },
};
const cache = {};
const mocked = {
  'react-native': { Platform: platform }, 'expo-crypto': { randomUUID: () => `uuid-${++uuid}` },
  'expo-constants': { __esModule: true, default: { expoConfig: { extra: { API_BASE_URL: 'https://example.edu' } } } },
  'expo-file-system': { File: class { info() { return { exists: true, size: 8 }; } open() { return { readBytes: async () => new Uint8Array([1]), close() {} }; } } }, 'expo-notifications': notify,
  '@/database/client': { getDatabase: async () => db },
};
function load(file) {
  if (cache[file]) return cache[file].exports;
  const mod = cache[file] = { exports: {} };
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const localRequire = name => {
    if (mocked[name]) return mocked[name];
    if (name === '@/features/notices/extraction') return load('src/features/notices/extraction.ts');
    if (name.startsWith('./')) return load(require('node:path').join(require('node:path').dirname(file), `${name}.ts`).replaceAll('\\', '/'));
    return require(name);
  };
  vm.runInNewContext(js, { exports: mod.exports, require: localRequire, module: mod, URL, FormData: FakeFormData, XMLHttpRequest: FakeXHR, Date, JSON, Error, Promise, Number, Array, Object, Set, console });
  return mod.exports;
}
(async () => {
  const model = load('src/features/timetable/model.ts');
  const api = load('src/features/timetable/extraction.ts');
  const image = load('src/features/notices/extraction.ts');
  const store = load('src/features/timetable/storage.ts');
  const reminders = load('src/features/timetable/reminders.ts');
  const response = { success: true, data: { entries: [{ subject: 'Biology', weekday: 'monday', startTime: '00:10', section: 'A', reviewIssues: [{ field: 'room' }] }, { subject: 'Lab', weekday: 'tuesday', startTime: '10:00', section: null }], warnings: ['Check the photo'] } };
  const draft = api.parseTimetable(response);
  assert.equal(draft.warnings[0], 'Check the photo'); assert.equal(draft.entries[0].reviewIssues[0].field, 'room');
  assert.equal(draft.entries[1].include, null); assert.ok(model.validateDraft(draft.entries, 'A').some(x => x.includes('unlabelled')));
  draft.entries[1].include = false; assert.equal(model.validateDraft(draft.entries, 'A').length, 0);
  const multi = [...draft.entries, { ...draft.entries[0], id: 'b', section: 'B' }]; assert.ok(model.validateDraft(multi, '').some(x => x.includes('Select a section')));
  assert.ok(model.validateEntry({ ...draft.entries[0], startTime: '25:70' }).some(x => x.includes('start time')));
  assert.ok(model.validateEntry({ ...draft.entries[0], date: '2026-02-30' }).length); assert.ok(model.validateEntry({ ...draft.entries[0], date: '2026-12-22' }).some(x => x.includes('match')));
  assert.throws(() => api.parseTimetable({ success: true, data: { entries: [], warnings: {} } }));
  platform.OS = 'web';
  await assert.rejects(image.validateImage({ mimeType: 'image/gif' }), /JPEG or PNG/);
  await assert.rejects(image.validateImage({ mimeType: 'image/jpeg', file: { size: 5 * 1024 * 1024 + 1 } }), /larger/);
  await image.validateImage({ mimeType: 'image/png', file: { size: 8, slice: () => ({ arrayBuffer: async () => new ArrayBuffer(1) }) } });
  platform.OS = 'android';
  httpResponse = { status: 200, body: response };
  await api.extractTimetable({ uri: 'file://poster.jpg', mimeType: 'image/jpeg', fileName: 'poster.jpg' });
  assert.equal(lastRequest.url, 'https://example.edu/api/timetables/extract'); assert.equal(lastRequest.timeout, 90000); assert.equal(lastRequest.body.fields.length, 1); assert.equal(lastRequest.body.fields[0][0], 'image');
  httpResponse = { status: 422, body: {} }; await assert.rejects(api.extractTimetable({ uri: 'file://poster.jpg', mimeType: 'image/jpeg' }), /No readable timetable/);
  httpResponse = { status: 200, body: { success: true, data: { entries: null, warnings: [] } } }; await assert.rejects(api.extractTimetable({ uri: 'file://poster.jpg', mimeType: 'image/jpeg' }), /Could not read/);
  const table = { id: 't1', section: 'A', offset: 30, active: true, reminderState: 'pending', revision: 1, createdAt: '2026-12-21T00:00:00Z', entries: [draft.entries[0]] };
  await store.saveTimetable(table); await store.saveTimetable(table);
  assert.equal((await store.listTimetables()).length, 1);
  await assert.rejects(store.saveTimetable({ ...table, id: 't2' }), /Disable your current/);
  await reminders.reconcileReminders(true); assert.equal((await store.listTimetables())[0].reminderState, 'off'); assert.equal(notifications.length, 0);
  granted = true; failSchedule = true; await reminders.reconcileReminders(true); assert.equal((await store.listTimetables())[0].reminderState, 'pending');
  failSchedule = false; await reminders.reconcileReminders(); assert.equal((await store.listTimetables())[0].reminderState, 'scheduled');
  assert.equal(notifications[0].trigger.weekday, 1); assert.equal(notifications[0].trigger.hour, 23); assert.equal(notifications[0].trigger.minute, 40);
  await store.setActive('t1', false); failCancel = true; await reminders.reconcileReminders(); assert.equal((await store.listTimetables())[0].reminderState, 'pending'); assert.equal(notifications.length, 1);
  failCancel = false; await reminders.reconcileReminders(); assert.equal(notifications.length, 0); assert.equal((await store.listTimetables())[0].reminderState, 'off');
  await assert.rejects(store.saveTimetable({ ...table, id: 't2' })); assert.equal((await store.listTimetables()).length, 1); // class ID collision rolls back the entire transaction
  await store.saveTimetable({ ...table, id: 't2', entries: [{ ...table.entries[0], id: 'new-class' }] }); assert.equal((await store.listTimetables()).length, 2);
  console.log('Timetable mocks passed: image validation; upload contract and error mapping; response/selection/date validation; SQLite idempotency and single-active rule; denied permission, failed scheduling, retry, weekly rollover and cancellation.');
})().catch(e => { console.error(e); process.exitCode = 1; });
