#!/usr/bin/env node
// Звіт і коментар Jira з одного джерела: qa-toolkit/tasks/<KEY>/run.json
//
//   node qa-toolkit/run-report/build.js CMS-28449            → report.html, report.md,
//        dev-comment-<прогін>.txt (є відкриті баги), jira-comment.txt (усі погоджені кейси Passed)
//   node qa-toolkit/run-report/build.js CMS-28449 --dev yurii → ще dev-comment-<прогін>-yurii.txt (лише його баги)
//   node qa-toolkit/run-report/build.js CMS-28449 --check    → лише перевірка run.json, нічого не пише
//
// Перепрогін = новий запис у runs[] + новий results[] у кейсах, що проганялись. Файли
// перегенеровуються повністю; копій retest-*.md більше не треба. Формат — README.md поруч.
'use strict';
const fs = require('fs');
const path = require('path');

const STATUSES = ['Passed', 'Failed', 'Partial', 'Blocked', 'Skipped'];
const IMG = /\.(png|jpe?g|gif|webp)$/i;
const evPath = e => String(e).split(' — ')[0].trim(); // доказ дефекту: «шлях — опис»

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
const skipped = [];

for (const c of cases) {
  c.results = c.results || [];
  for (const r of c.results) {
    if (!STATUSES.includes(r.status)) warnings.push(`${c.id}: невідомий статус «${r.status}» (дозволено: ${STATUSES.join(', ')})`);
    if (!runById[r.run]) warnings.push(`${c.id}: прогін «${r.run}» не описаний у runs[]`);
    if (r.note && r.note.length > 250) warnings.push(`${c.id}: нотатка ${r.note.length} симв. — коротко «дія → результат», подробиці в дефект або sections[]`);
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
for (const d of defects) for (const e of (d.evidence || []).map(evPath)) if (!e.includes('*') && !fs.existsSync(path.join(dir, e))) warnings.push(`${d.id}: файл доказу не існує — ${e}`);
for (const c of cases) for (const r of c.results) if (r.defect && !defects.find(d => d.id === r.defect)) warnings.push(`${c.id}: посилання на неіснуючий дефект ${r.defect}`);

if (flag('--check')) { report(); process.exit(warnings.length ? 1 : 0); }

// ---------- зведення ----------
const counts = Object.fromEntries(STATUSES.map(s => [s, 0]));
for (const c of cases) if (c.last) counts[c.last.status]++;
const openD = defects.filter(d => d.status === 'open');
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
  if (d.status === 'open') {
    const al = x => x == null ? [] : Array.isArray(x) ? x : [x];
    const extra = [...al(d.console).map(e => `<b>Консоль:</b> <code>${esc(e)}</code>`), ...al(d.requests).map(e => `<b>Запит:</b> <code>${esc(e)}</code>`),
      ...al(d.logs).map(l => typeof l === 'string' ? `<b>Лог:</b> ${inline(l)}` : `<b>Лог:</b> ${esc(l.level || 'Error')} ${inline(l.message || '')} — <code>_id ${esc(l.id)}</code>, <code>${esc(l.index)}</code>`)];
    if (extra.length) h.push(`<p>${extra.join('<br>')}</p>`);
  }
  for (const e of (d.evidence || []).map(evPath).filter(e => IMG.test(e) && !e.includes('*'))) h.push(figure(e, e));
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

// ---------- коментарі ----------
// Два різні тексти з різними правилами — memory: feedback_jira_comment_passed_cases_txt, feedback_jira_comment_bugs_format.
//  • jira-comment.txt — фінальний «що зроблено й як працює». Лише коли ВСІ погоджені кейси (усе, крім Skipped) — Passed.
//    Тільки позитивні кейси; без стендів, дат, логів.
//  • dev-comment-<прогін>[-<dev>].txt — розробнику, щоразу, коли є відкриті дефекти. Лише баги: кроки, фактично,
//    очікувано, плюс консоль, запити й логи (_id/_index). Ім'я з id прогону — попередні не затираються.
// Txt без розмітки, крім *заголовка* над нумерованим списком; розділювач «->».
const clean = t => (t.join('\n') + '\n').replace(/\n{3,}/g, '\n\n').replace(/→/g, '->');
const arr = x => x == null ? [] : Array.isArray(x) ? x : [x];
const written = ['report.html', 'report.md'];

// ---------- bugs.md ----------
// Довга форма дефектів — похідна від defects[], руками не пишеться. Рукописний bugs.md (без маркера) не чіпаємо.
const BUGS_MARK = '<!-- згенеровано build.js з run.json — правити defects[] у run.json -->';
const bugsFile = path.join(dir, 'bugs.md');
if (defects.length) {
  const old = fs.existsSync(bugsFile) ? fs.readFileSync(bugsFile, 'utf8') : '';
  if (old.trim() && !old.startsWith(BUGS_MARK)) warnings.push('bugs.md написаний руками — не перезаписую; перенести дефекти в defects[] і видалити файл');
  else {
    const b = [BUGS_MARK, `# ${run.key} — дефекти`, ''];
    for (const d of defects) {
      const kind = d.type === 'subtask' ? 'Подзадача' : 'Error';
      const st = d.status === 'fixed' ? `**Виправлено** (${short(d.fixedIn)})` : d.status === 'withdrawn' ? `**Знято:** ${d.withdrawnReason || ''}` : '**Відкрито**';
      b.push(`## ${d.id}. ${d.title} (${d.severity || '?'}, ${kind})`, '');
      b.push(`${st}${d.dev ? ` · розробник: ${d.dev}` : ''}${d.cases?.length ? ` · кейси: ${d.cases.join(', ')}` : ''}${d.origin ? ` · ${d.origin}` : ''}`, '');
      if (d.steps) b.push('**Кроки**', d.steps, '');
      if (d.actual) b.push(`**Фактично:** ${d.actual}`, '');
      if (d.expected) b.push(`**Очікувано:** ${d.expected}`, '');
      if (d.cause) b.push(`**Причина:** ${d.cause}`, '');
      for (const x of arr(d.console)) b.push(`**Консоль:** \`${x}\``);
      for (const x of arr(d.requests)) b.push(`**Запит:** \`${x}\``);
      for (const l of arr(d.logs)) b.push(typeof l === 'string' ? `**Лог:** ${l}` : `**Лог:** ${l.level || 'Error'} ${l.message || ''} — _id \`${l.id}\`, \`${l.index}\``);
      if (arr(d.console).length + arr(d.requests).length + arr(d.logs).length) b.push('');
      if (d.evidence?.length) { b.push('**Докази:**'); for (const e of d.evidence) b.push(`- ${e}`); b.push(''); }
      if (d.notes) b.push(d.notes, '');
    }
    fs.writeFileSync(bugsFile, b.join('\n'), 'utf8');
    written.push('bugs.md');
  }
}
const dev = opt('--dev');
const forDev = (x, d) => !d || !x.dev || x.dev === d;

const notPassed = cases.filter(c => c.last && c.last.status !== 'Passed' && c.last.status !== 'Skipped');
if (!notPassed.length && cases.length) {
  const j = run.jira || {};
  const out = []; let n = 0;
  if (j.summary) out.push(j.summary, ''); else warnings.push('jira.summary порожній — фінальний коментар без підсумку зверху');
  const passed = cases.filter(c => c.last.status === 'Passed' && c.jira !== false);
  let headerDone = false;
  for (const gid of [...groups.map(g => g.id), undefined]) {
    const list = passed.filter(c => c.group === gid);
    if (!list.length) continue;
    const g = groups.find(x => x.id === gid);
    if (g) out.push(g.title); else if (!headerDone) out.push('Перевірено');
    headerDone = true;
    for (const c of list) out.push(`${++n}. ${c.jira || `${c.title} -> ${c.expected || ''}`}`);
    out.push('');
  }
  if (j.outro) out.push(j.outro);
  out.push(j.attachments || 'Скріншоти й GIF — у вкладенні.');
  const text = clean(out);
  for (const [re, why] of [[/kibana|_id\b|logstash/i, 'логи'], [/foxtrot\.cloud|samodzin|dev_\d+|#\d{4,}/i, 'стенд або збірку']])
    if (re.test(text)) warnings.push(`jira-comment: схоже на ${why} — у фінальному коментарі їх не має бути`);
  fs.writeFileSync(path.join(dir, 'jira-comment.txt'), text, 'utf8'); written.push('jira-comment.txt');
} else {
  const why = notPassed.map(c => `${c.id} ${c.last.status}`).join(', ');
  skipped.push(`jira-comment.txt не згенеровано — ще не всі погоджені кейси Passed: ${why}`);
  if (fs.existsSync(path.join(dir, 'jira-comment.txt'))) warnings.push('у папці лежить старий jira-comment.txt, а кейси вже не всі Passed — не публікувати його');
}

function devComment(d) {
  const open = openD.filter(x => forDev(x, d));
  if (!open.length) return null;
  const out = []; let n = 0;
  const intro = (d && latestRun.devSummaryByDev?.[d]) || latestRun.devSummary;
  if (intro) out.push(intro, ''); else warnings.push(`runs[${latestRun.id}].devSummary порожній — коментар розробнику без вступу`);
  const typeTitle = { error: 'Помилки', subtask: 'Подзадачі' };
  for (const t of [...new Set(open.map(x => x.type || 'error'))]) {
    out.push(typeTitle[t] || 'Дефекти');
    for (const x of open.filter(x => (x.type || 'error') === t)) {
      out.push(`${++n}. ${x.title} (${x.severity || '?'})${x.origin ? ` - ${x.origin}` : ''}`,
        `Кроки: ${x.steps}`, `Фактично: ${x.actual}`, `Очікувано: ${x.expected}`);
      for (const e of arr(x.console)) out.push(`Консоль: ${e}`);
      for (const e of arr(x.requests)) out.push(`Запит: ${e}`);
      for (const l of arr(x.logs)) out.push(typeof l === 'string' ? `Лог: ${l}` :
        `Лог: ${l.level || 'Error'} ${l.message || ''} (_id ${l.id}, _index ${l.index})`.replace(/\s+\(/, ' ('));
      out.push('');
    }
  }
  if (latestRun.devOutro) out.push(latestRun.devOutro);
  out.push(latestRun.devAttachments || 'Скріншоти й GIF — у вкладенні.');
  return clean(out);
}
if (latestRun) for (const d of dev ? [undefined, dev] : [undefined]) {
  const text = devComment(d);
  const f = `dev-comment-${latestRun.id}${d ? `-${d}` : ''}.txt`;
  if (text) { fs.writeFileSync(path.join(dir, f), text, 'utf8'); written.push(f); }
  else if (d) skipped.push(`${f} — відкритих дефектів для ${d} немає`);
}
if (!openD.length) skipped.push('dev-comment — відкритих дефектів немає');

report();
function report() {
  console.log(`${run.key}: ${summaryLineSafe()}`);
  if (!flag('--check')) console.log(`Записано в ${path.relative(process.cwd(), dir) || dir}: ${written.join(', ')}`);
  for (const s of skipped) console.log(`  · ${s}`);
  if (warnings.length) { console.log(`\nПопередження (${warnings.length}):`); for (const w of warnings) console.log(`  - ${w}`); }
}
function summaryLineSafe() { const c = Object.fromEntries(STATUSES.map(s => [s, 0])); for (const x of cases) if (x.last) c[x.last.status]++; return `Всього: ${cases.length} · ` + STATUSES.map(s => `${s}: ${c[s]}`).join(' · '); }
