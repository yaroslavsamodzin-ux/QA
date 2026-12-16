#!/usr/bin/env node
// rj — точкова робота з run.json без читання файла цілком (економія токенів).
//
//   node qa-toolkit/run-report/rj.js show   <KEY>                 → зведення: прогони, кейси (останній статус), дефекти — по рядку
//   node qa-toolkit/run-report/rj.js show   <KEY> <ID>            → один кейс / дефект / прогін як JSON
//   node qa-toolkit/run-report/rj.js result <KEY> <CASE> <STATUS> [--note "…"] [--ev шлях]… [--defect D1] [--run r2]
//                                                                 → дописати результат кейсу (прогін — останній, якщо не вказано)
//   node qa-toolkit/run-report/rj.js case   <KEY> -  <<'EOF' {…} EOF → створити / доповнити кейс за id (поля зливаються)
//   node qa-toolkit/run-report/rj.js defect <KEY> -  <<'EOF' {…} EOF → те саме для дефекту
//   node qa-toolkit/run-report/rj.js run    <KEY> -  <<'EOF' {…} EOF → те саме для прогону
//
// JSON — зі stdin (`-`) через heredoc з лапками навколо EOF: апострофи й кирилиця проходять без екранування.
// Масиви при злитті замінюються, не дописуються (крім result — він завжди додає новий запис).
'use strict';
const fs = require('fs');
const path = require('path');

const STATUSES = ['Passed', 'Failed', 'Partial', 'Blocked', 'Skipped'];
const [cmd, key, ...rest] = process.argv.slice(2);
const die = m => { console.error(m); process.exit(2); };
if (!cmd || !key) die('Використання: rj.js show|result|case|defect|run <KEY> … (докладно — шапка файла)');

const toolkit = path.resolve(__dirname, '..');
function findFile(t) {
  for (const d of [t, path.join(toolkit, 'tasks', t), path.join(toolkit, 'tasks', '_done', t)]) {
    const f = path.join(d, 'run.json');
    if (fs.existsSync(f)) return f;
  }
  die(`run.json не знайдено для «${t}» (tasks/ і tasks/_done/)`);
}
const file = findFile(key);
const run = JSON.parse(fs.readFileSync(file, 'utf8'));
const save = () => fs.writeFileSync(file, JSON.stringify(run, null, 2) + '\n', 'utf8');
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' '); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const latest = () => (run.runs || [])[run.runs.length - 1];

function opts(list) {
  const o = { ev: [] };
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a === '--ev') o.ev.push(list[++i]);
    else if (a.startsWith('--')) o[a.slice(2)] = list[++i];
    else (o._ = o._ || []).push(a);
  }
  return o;
}
function stdinJson() {
  const txt = fs.readFileSync(0, 'utf8');
  try { return JSON.parse(txt); } catch (e) { die(`stdin не JSON: ${e.message}`); }
}
function upsert(listName, obj) {
  if (!obj.id) die('потрібне поле id');
  run[listName] = run[listName] || [];
  const cur = run[listName].find(x => x.id === obj.id);
  if (cur) Object.assign(cur, obj); else run[listName].push(obj);
  save();
  console.log(`${cur ? 'оновлено' : 'додано'} ${listName}/${obj.id}`);
}

switch (cmd) {
  case 'show': {
    const id = rest[0];
    if (id) {
      const hit = (run.cases || []).find(x => x.id === id) || (run.defects || []).find(x => x.id === id) || (run.runs || []).find(x => x.id === id);
      if (!hit) die(`${id} не знайдено`);
      console.log(JSON.stringify(hit, null, 2));
      break;
    }
    console.log(`${run.key} — ${run.title}`);
    for (const r of run.runs || []) console.log(`run ${r.id} ${r.short || ''} ${cut(r.label, 60)}`);
    const runShort = id => ((run.runs || []).find(r => r.id === id) || {}).short || id;
    for (const c of run.cases || []) {
      const l = (c.results || [])[c.results.length - 1] || {};
      console.log(`${c.id}\t${l.status || '—'}${l.run ? ' ' + runShort(l.run) : ''}${l.defect ? ' ' + l.defect : ''}\t${cut(c.title, 70)}`);
    }
    for (const d of run.defects || []) console.log(`${d.id}\t${d.status} ${d.severity || ''}\t${cut(d.title, 70)}`);
    break;
  }
  case 'result': {
    const o = opts(rest);
    const [caseId, status] = o._ || [];
    if (!caseId || !STATUSES.includes(status)) die(`result <KEY> <CASE> <${STATUSES.join('|')}> [--note] [--ev]… [--defect] [--run]`);
    const c = (run.cases || []).find(x => x.id === caseId);
    if (!c) die(`кейс ${caseId} не знайдено — спершу rj.js case`);
    const runId = o.run || (latest() || {}).id;
    if (!runId) die('у runs[] немає прогонів — спершу rj.js run');
    const r = { run: runId, status };
    if (o.ev.length) r.evidence = o.ev;
    if (o.note) r.note = o.note;
    if (o.defect) r.defect = o.defect;
    for (const e of o.ev) if (!e.includes('*') && !fs.existsSync(path.join(path.dirname(file), e))) console.warn(`⚠ файл доказу не існує — ${e}`);
    if (o.note && o.note.length > 200) console.warn(`⚠ нотатка ${o.note.length} симв. — «дія → результат», деталі в дефект`);
    c.results = c.results || [];
    c.results.push(r);
    save();
    console.log(`${caseId}: ${status} (${runId})`);
    break;
  }
  case 'case': upsert('cases', stdinJson()); break;
  case 'defect': upsert('defects', stdinJson()); break;
  case 'run': upsert('runs', stdinJson()); break;
  default: die(`невідома команда «${cmd}»`);
}
