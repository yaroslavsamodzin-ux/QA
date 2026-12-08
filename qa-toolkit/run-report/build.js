#!/usr/bin/env node
// Звіт і коментар Jira з одного джерела: qa-toolkit/tasks/<KEY>/run.json
//
//   node qa-toolkit/run-report/build.js CMS-28449            → report.html, report.md, jira-comment.txt
//   node qa-toolkit/run-report/build.js CMS-28449 --dev yurii → ще jira-comment-yurii.txt (лише його дефекти)
//   node qa-toolkit/run-report/build.js CMS-28449 --check    → лише перевірка run.json, нічого не пише
//
// Перепрогін = новий запис у runs[] + новий results[] у кейсах, що проганялись. Файли
// перегенеровуються повністю; копій retest-*.md більше не треба. Формат — README.md поруч.
'use strict';
const fs = require('fs');
const path = require('path');

const STATUSES = ['Passed', 'Failed', 'Partial', 'Blocked', 'Skipped'];
const IMG = /\.(png|jpe?g|gif|webp)$/i;

// ---------- аргументи ----------
const args = process.argv.slice(2);
const target = args.find(a => !a.startsWith('--'));
const flag = n => args.includes(n);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
if (!target) { console.error('Використання: build.js <KEY|шлях-до-папки> [--dev <id>] [--check]'); process.exit(2); }

const toolkit = path.resolve(__dirname, '..');
function findDir(t) {
  if (fs.existsSync(path.join(t, 'run.json'))) return path.resolve(t);
  for (const d of [path.join(toolkit, 'tasks', t), path.join(toolkit, 'tasks', '_done', t)])
    if (fs.existsSync(path.join(d, 'run.json'))) return d;
  console.error(`run.json не знайдено для «${t}» (шукав у tasks/ і tasks/_done/)`); process.exit(2);
}
const dir = findDir(target);
const run = JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8'));

// ---------- нормалізація ----------
const runs = run.runs || [];
const runById = Object.fromEntries(runs.map(r => [r.id, r]));
const latestRun = runs[runs.length - 1];
const short = id => (runById[id] && runById[id].short) || id;
const cases = run.cases || [];
const defects = run.defects || [];
const groups = run.groups || [];
const warnings = [];

for (const c of cases) {
  c.results = c.results || [];
  for (const r of c.results) {
    if (!STATUSES.includes(r.status)) warnings.push(`${c.id}: невідомий статус «${r.status}» (дозволено: ${STATUSES.join(', ')})`);
    if (!runById[r.run]) warnings.push(`${c.id}: прогін «${r.run}» не описаний у runs[]`);
    if (r.status === 'Passed' && !(r.evidence && r.evidence.length) && !r.note)
      warnings.push(`${c.id}: Passed без доказу й без нотатки — чим підтверджено?`);
    for (const e of r.evidence || []) {
      if (e.includes('*')) continue;
      if (!fs.existsSync(path.join(dir, e))) warnings.push(`${c.id}: файл доказу не існує — ${e}`);
    }
  }
  c.last = c.results[c.results.length - 1];
  if (!c.last) warnings.push(`${c.id}: жодного результату`);
  if (c.group && !groups.find(g => g.id === c.group)) warnings.push(`${c.id}: група «${c.group}» не описана в groups[]`);
}
for (const d of defects) {
  if (!['open', 'fixed', 'withdrawn'].includes(d.status)) warnings.push(`${d.id}: status має бути open | fixed | withdrawn`);
  if (d.status === 'open' && !(d.steps && d.actual && d.expected)) warnings.push(`${d.id}: відкритому дефекту потрібні steps / actual / expected для коментаря`);
  if (d.status === 'fixed' && !d.fixedIn) warnings.push(`${d.id}: fixed без fixedIn (у якому прогоні перевірено)`);
}
for (const c of cases) for (const r of c.results) if (r.defect && !defects.find(d => d.id === r.defect)) warnings.push(`${c.id}: посилання на неіснуючий дефект ${r.defect}`);

if (flag('--check')) { report(); process.exit(warnings.length ? 1 : 0); }

// ---------- зведення ----------
const counts = Object.fromEntries(STATUSES.map(s => [s, 0]));
for (const c of cases) if (c.last) counts[c.last.status]++;
const openD = defects.filter(d => d.status === 'open');
const fixedNow = defects.filter(d => d.status === 'fixed' && d.fixedIn === latestRun?.id);
const summaryLine = `Всього: ${cases.length} · ` + STATUSES.map(s => `${s}: ${counts[s]}`).join(' · ');
const defLine = `Дефектів відкрито: ${openD.length}` + (openD.length ? ` (${sevCount(openD)})` : '') +
  ` · виправлено: ${defects.filter(d => d.status === 'fixed').length} · знято: ${defects.filter(d => d.status === 'withdrawn').length}`;
function sevCount(list) { const m = {}; for (const d of list) m[d.severity || '?'] = (m[d.severity || '?'] || 0) + 1; return Object.entries(m).map(([k, v]) => `${v} ${k}`).join(', '); }
const history = c => c.results.length > 1 ? c.results.map(r => `${short(r.run)} ${r.status}`).join(' → ') : '';
const staleNote = c => c.last && latestRun && c.last.run !== latestRun.id ? `з прогону ${short(c.last.run)}` : '';

// ---------- report.md ----------
const md = [];
md.push(`# Звіт про тестування — ${run.key} «${run.title}»`, '');
if (run.links) md.push(run.links, '');
md.push('## Прогони');
for (const r of runs) md.push(`- **${r.short || r.id}** — ${r.label || ''}${r.time ? ` · ${r.time}` : ''}`);
md.push('');
if (latestRun?.env?.length) { md.push(`## Середовище (останній прогін, ${latestRun.short || latestRun.id})`); for (const e of latestRun.env) md.push(`- ${e}`); md.push(''); }
md.push('## Зведення', summaryLine, defLine, '');
if (latestRun?.summary) md.push(latestRun.summary, '');
for (const s of run.sections || []) md.push(`## ${s.title}`, s.md, '');
md.push('## Кейси', '| № | Кейс | Очікували | Статус | Історія | Доказ | Нотатка |', '|---|---|---|---|---|---|---|');
for (const c of cases) {
  const l = c.last || {};
  const note = [l.defect, l.note, staleNote(c)].filter(Boolean).join('; ');
  md.push(`| ${c.id} | ${cell(c.title)} | ${cell(c.expected)} | ${l.status || ''} | ${history(c)} | ${cell((l.evidence || []).join(', ') || '—')} | ${cell(note)} |`);
}
md.push('');
md.push('## Дефекти', 'Повні описи з URL і кодами — `bugs.md`.');
for (const d of defects) {
  const mark = d.status === 'withdrawn' ? `~~${d.id}~~ — знято: ${d.withdrawnReason || ''}` :
    `${d.id} (${d.severity || '?'}) — ${d.title}${d.status === 'fixed' ? ` — **виправлено** (${short(d.fixedIn)})` : ''}`;
  md.push(`- ${mark}${d.cases?.length ? ` [${d.cases.join(', ')}]` : ''}`);
}
md.push('');
if (run.questions) md.push('## Питання', run.questions, '');
if (run.logs) md.push('## Логи', run.logs, '');
if (run.risks) md.push('## Покриття й ризики', run.risks, '');
if (latestRun?.verdict) md.push('## Вердикт', latestRun.verdict, '');
fs.writeFileSync(path.join(dir, 'report.md'), md.join('\n'), 'utf8');
function cell(s) { return String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' '); }

// ---------- report.html ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1">$1</a>');
}
function block(text) { // мінімальний markdown: абзаци, списки, ![](img)
  const out = []; let list = false;
  for (const line of String(text || '').split('\n')) {
    const img = line.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/);
    if (/^\s*-\s+/.test(line)) { if (!list) { out.push('<ul>'); list = true; } out.push(`<li>${inline(line.replace(/^\s*-\s+/, ''))}</li>`); continue; }
    if (list) { out.push('</ul>'); list = false; }
    if (img) out.push(figure(img[2], img[1]));
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push('</ul>');
  return out.join('\n');
}
function figure(src, cap) { return `<figure><a href="${esc(src)}"><img src="${esc(src)}" loading="lazy" alt="${esc(cap || src)}"></a><figcaption>${esc(cap || src)}</figcaption></figure>`; }
const evLink = e => e.includes('*') ? `<code>${esc(e)}</code>` : `<a href="${esc(e)}">${esc(path.basename(e))}</a>`;

const h = [];
h.push(`<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(run.key)} — звіт</title><style>
:root{--bg:#fff;--fg:#1d1d1f;--mut:#6b6b70;--line:#e3e3e6;--pass:#1a7f37;--fail:#c62828;--part:#b26a00;--blk:#6a3fb0;--skip:#6b6b70}
@media (prefers-color-scheme: dark){:root{--bg:#16161a;--fg:#ececf0;--mut:#a0a0a8;--line:#33333a}}
body{background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;margin:0;padding:24px 16px}
main{max-width:1200px;margin:0 auto} h1{font-size:24px} h2{margin-top:32px;border-bottom:1px solid var(--line);padding-bottom:4px}
table{border-collapse:collapse;width:100%;font-size:13px;display:block;overflow-x:auto} th,td{border:1px solid var(--line);padding:4px 6px;vertical-align:top;text-align:left}
td.st{font-weight:600;white-space:nowrap} .Passed{color:var(--pass)} .Failed{color:var(--fail)} .Partial{color:var(--part)} .Blocked{color:var(--blk)} .Skipped{color:var(--skip)}
.hist{color:var(--mut);font-size:12px} .stale{color:var(--mut);font-style:italic}
.pills span{display:inline-block;margin:0 6px 6px 0;padding:2px 10px;border-radius:999px;border:1px solid currentColor;font-weight:600}
code{font-size:12px} a{color:inherit} figure{margin:16px 0} figure img{width:100%;height:auto;border:1px solid var(--line)} figcaption{color:var(--mut);font-size:13px}
</style></head><body><main>`);
h.push(`<h1>Звіт про тестування — ${esc(run.key)} «${esc(run.title)}»</h1>`);
if (run.links) h.push(`<p>${inline(run.links)}</p>`);
h.push('<h2>Прогони</h2><ul>' + runs.map(r => `<li><b>${esc(r.short || r.id)}</b> — ${inline(r.label || '')}${r.time ? ` · ${esc(r.time)}` : ''}</li>`).join('') + '</ul>');
if (latestRun?.env?.length) h.push(`<h2>Середовище (останній прогін, ${esc(latestRun.short || latestRun.id)})</h2><ul>` + latestRun.env.map(e => `<li>${inline(e)}</li>`).join('') + '</ul>');
h.push('<h2>Зведення</h2><p class="pills">' + `<span>Всього: ${cases.length}</span>` + STATUSES.map(s => `<span class="${s}">${s}: ${counts[s]}</span>`).join('') + '</p>');
h.push(`<p>${esc(defLine)}</p>`);
if (latestRun?.summary) h.push(block(latestRun.summary));
for (const s of run.sections || []) h.push(`<h2>${esc(s.title)}</h2>${block(s.md)}`);
h.push('<h2>Кейси</h2><table><tr><th>№</th><th>Кейс</th><th>Очікували</th><th>Статус</th><th>Доказ</th><th>Нотатка</th></tr>');
for (const c of cases) {
  const l = c.last || {};
  const hist = history(c) ? `<div class="hist">${esc(history(c))}</div>` : '';
  const stale = staleNote(c) ? `<div class="stale">${esc(staleNote(c))}</div>` : '';
  h.push(`<tr id="${esc(c.id)}"><td>${esc(c.id)}</td><td>${inline(c.title)}</td><td>${inline(c.expected || '')}</td><td class="st ${esc(l.status)}">${esc(l.status || '')}${hist}${stale}</td><td>${(l.evidence || []).map(evLink).join('<br>') || '—'}</td><td>${l.defect ? `<a href="#${esc(l.defect)}">${esc(l.defect)}</a> ` : ''}${inline(l.note || '')}</td></tr>`);
}
h.push('</table>');
h.push('<h2>Дефекти</h2><p>Повні описи з URL і кодами — <code>bugs.md</code>.</p>');
for (const d of defects) {
  if (d.status === 'withdrawn') { h.push(`<p id="${esc(d.id)}"><s>${esc(d.id)} — ${inline(d.title)}</s> — знято: ${inline(d.withdrawnReason || '')}</p>`); continue; }
  const st = d.status === 'fixed' ? ` <span class="Passed">виправлено (${esc(short(d.fixedIn))})</span>` : ' <span class="Failed">відкрито</span>';
  h.push(`<h3 id="${esc(d.id)}">${esc(d.id)} (${esc(d.severity || '?')}) — ${inline(d.title)}${st}</h3>`);
  if (d.cases?.length) h.push(`<p>Кейси: ${d.cases.map(id => `<a href="#${esc(id)}">${esc(id)}</a>`).join(', ')}</p>`);
  if (d.status === 'open') h.push(`<p><b>Кроки:</b> ${inline(d.steps)}<br><b>Фактично:</b> ${inline(d.actual)}<br><b>Очікувано:</b> ${inline(d.expected)}</p>`);
  for (const e of (d.evidence || []).filter(e => IMG.test(e) && !e.includes('*'))) h.push(figure(e, e));
}
if (run.questions) h.push(`<h2>Питання</h2>${block(run.questions)}`);
if (run.logs) h.push(`<h2>Логи</h2>${block(run.logs)}`);
if (run.risks) h.push(`<h2>Покриття й ризики</h2>${block(run.risks)}`);
if (latestRun?.verdict) h.push(`<h2>Вердикт</h2>${block(latestRun.verdict)}`);
// кадри останнього прогону: на всю ширину, клік — повний розмір
const shots = [...new Set(cases.flatMap(c => (c.last?.run === latestRun?.id ? c.last.evidence || [] : [])).filter(e => IMG.test(e) && !e.includes('*')))];
if (shots.length) { h.push(`<h2>Докази останнього прогону</h2>`); for (const s of shots) h.push(figure(s, s)); }
h.push('</main></body></html>');
fs.writeFileSync(path.join(dir, 'report.html'), h.join('\n'), 'utf8');

// ---------- jira-comment*.txt ----------
// Формат — memory: feedback_jira_comment_passed_cases_txt + feedback_jira_comment_bugs_format.
// Без стендів, дат і логів; єдина розмітка — *заголовок* над нумерованим списком; розділювач «->».
function comment(dev) {
  const forDev = x => !dev || !x.dev || x.dev === dev;
  const out = []; let n = 0;
  const j = run.jira || {};
  const intro = (dev && j.summaryByDev?.[dev]) || j.summary;
  if (intro) out.push(intro, '');
  const fixed = fixedNow.filter(forDev);
  if (fixed.length) { out.push('*Виправлено*'); for (const d of fixed) out.push(`${++n}. ${d.fixedText || d.title}`); out.push(''); }
  const open = openD.filter(forDev);
  const typeTitle = { error: 'Помилки', subtask: 'Подзадачі' };
  for (const t of [...new Set(open.map(d => d.type || 'error'))]) {
    out.push(`*${typeTitle[t] || 'Дефекти'}*`);
    for (const d of open.filter(d => (d.type || 'error') === t)) {
      out.push(`${++n}. ${d.title} (${d.severity || '?'})${d.origin ? ` - ${d.origin}` : ''}`,
        `Кроки: ${d.steps}`, `Фактично: ${d.actual}`, `Очікувано: ${d.expected}`, '');
    }
  }
  const passed = cases.filter(c => c.last?.status === 'Passed' && c.jira !== false && forDev(c));
  const order = [...groups.map(g => g.id), undefined];
  let headerDone = false;
  for (const gid of order) {
    const list = passed.filter(c => c.group === gid);
    if (!list.length) continue;
    const g = groups.find(x => x.id === gid);
    if (g) out.push(`*${g.title}*`);
    else if (!headerDone) out.push('*Перевірено*');
    headerDone = true;
    for (const c of list) out.push(`${++n}. ${c.jira || `${c.title} -> ${c.expected || ''}`}`);
    out.push('');
  }
  if (j.outro) out.push(j.outro);
  out.push(j.attachments || 'Скріншоти й GIF — у вкладенні.');
  const text = (out.join('\n') + '\n').replace(/\n{3,}/g, '\n\n').replace(/→/g, '->');
  for (const [re, why] of [[/kibana|_id\b|logstash/i, 'логи'], [/foxtrot\.cloud|samodzin|dev_\d+|#\d{4,}/i, 'стенд або збірка']])
    if (re.test(text.replace(/^Кроки:.*$/gm, ''))) warnings.push(`коментар${dev ? ` (${dev})` : ''}: схоже на ${why} поза «Кроки» — у коментарі їх не має бути`);
  return text;
}
const written = ['report.html', 'report.md'];
fs.writeFileSync(path.join(dir, 'jira-comment.txt'), comment(), 'utf8'); written.push('jira-comment.txt');
const dev = opt('--dev');
if (dev) { const f = `jira-comment-${dev}.txt`; fs.writeFileSync(path.join(dir, f), comment(dev), 'utf8'); written.push(f); }

report();
function report() {
  console.log(`${run.key}: ${summaryLineSafe()}`);
  if (!flag('--check')) console.log(`Записано в ${path.relative(process.cwd(), dir) || dir}: ${written.join(', ')}`);
  if (warnings.length) { console.log(`\nПопередження (${warnings.length}):`); for (const w of warnings) console.log(`  - ${w}`); }
}
function summaryLineSafe() { const c = Object.fromEntries(STATUSES.map(s => [s, 0])); for (const x of cases) if (x.last) c[x.last.status]++; return `Всього: ${cases.length} · ` + STATUSES.map(s => `${s}: ${c[s]}`).join(' · '); }
