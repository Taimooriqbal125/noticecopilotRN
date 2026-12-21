// Focused JavaScript-side checks; Android delivery and sound require a device build.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), ts = require('typescript');
let state = { exactAllowed: true, notificationsEnabled: true, pending: false, ringing: false, time: 0, source: '' }, granted = true, calls = [];
const native = { status: async () => ({...state}), schedule: async (time, title, source) => { calls.push(['schedule', time, title, source]); state = {...state, time, source, pending: true}; }, cancel: async () => { calls.push(['cancel']); state.pending = false; }, stop: async () => { calls.push(['stop']); state.ringing = false; }, openExactAlarmSettings: async () => {} };
const notifications = { getPermissionsAsync: async () => ({granted}), requestPermissionsAsync: async () => ({granted}) };
const code = ts.transpileModule(fs.readFileSync('src/features/alarms/native-alarm.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const box = { exports: {}, require: name => name === 'expo' ? { requireOptionalNativeModule: () => native } : name === 'expo-notifications' ? notifications : name === 'react-native' ? { Platform: { OS: 'android' } } : require(name), Date, Error, Promise };
vm.runInNewContext(code, box);
(async () => {
  const api = box.exports, when = new Date(Date.now() + 60000);
  state.exactAllowed = false; await assert.rejects(api.setAudibleAlarm(when, 'Class', 'timetable:1'), /exact alarms/); assert.equal(calls.length, 0);
  state.exactAllowed = true; granted = false; await assert.rejects(api.setAudibleAlarm(when, 'Class', 'timetable:1'), /notifications/); assert.equal(calls.length, 0);
  granted = true; state.notificationsEnabled = false; await assert.rejects(api.setAudibleAlarm(when, 'Class', 'timetable:1'), /channel/); assert.equal(calls.length, 0);
  state.notificationsEnabled = true; await api.setAudibleAlarm(when, 'Class', 'timetable:1'); assert.equal(calls[0][0], 'schedule');
  await assert.rejects(api.setAudibleAlarm(when, 'Other', 'notice:2'), /already set/);
  await api.clearTimetableAlarm('other'); assert.equal(state.pending, true);
  await api.clearTimetableAlarm('1'); assert.equal(state.pending, false); assert.equal(calls[1][0], 'cancel');
  state = {...state, ringing: true, source: 'timetable:1'}; await api.clearTimetableAlarm('1'); assert.equal(state.ringing, false); assert.equal(calls[2][0], 'stop');
  console.log('Audible alarm mocks passed: permissions, one-at-a-time scheduling, and timetable-specific cancellation/stop.');
})().catch(error => { console.error(error); process.exitCode = 1; });
