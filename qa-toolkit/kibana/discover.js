#!/usr/bin/env node
// Kibana Error за період тестування — без JS у Kibana (його блокує readonly-hook) і без ES API.
//
// 1) URL Discover з абсолютним часом і колонками _id/_index:
//      node qa-toolkit/kibana/discover.js url --stand samodzin --from "2026-12-08 10:00" [--to "…"] [--kql "…"] [--env dyn|stage|prod]
//    Час — київський (так, як ти його бачиш на годиннику); ISO з Z теж приймається.
//    У Work Chrome: navigate на HOME (друкується), потім окремим navigate на URL, зачекати ~10 с, get_page_text.
// 2) Текст сторінки — у файл, і розібрати:
//      node qa-toolkit/kibana/discover.js parse <page.txt> --out qa-toolkit/tasks/<KEY>/evidence/kibana-errors.md
//    Групує однакові помилки, рахує, дає _id/_index кожного документа, позначає відомий шум,
//    час переводить з поясу браузера в київський. Поруч пише .json для run.json (defects[].logs / logs).
'use strict';
const fs = require('fs');
const path = require('path');

const ENVS = {
  dyn:   { base: 'http://foxtrot01-dev-dyn-kibana-g.foxtrot.cloud', view: 'aee7f12d-a673-4b83-8a93-f32ff9600304', stand: s => `fields.LogType:*${s}*` },
  stage: { base: 'http://foxtrot01-stage-kibana.foxtrot.local',     view: 'f030a337-d73b-42ea-8b24-74031e8f34e2', stand: () => '' },
  prod:  { base: 'https://logs.foxtrot.ua',                          view: '39174ea1-1c53-470b-91a9-aea0b172e8a6', stand: () => '' },
};
const KYIV = 'Europe/Kyiv';
const BROWSER_TZ = 'Europe/Warsaw'; // Discover малює час у поясі браузера Work Chrome (dateFormat:tz = Browser)
const COLUMNS = ['_id', '_index', 'level', 'fields.LogType', 'message', 'fields.RequestPath'];

// Відомий фон dyn-стендів: не від MR, але у звіті згадується одним рядком з кількістю.
const NOISE = [
  { re: /^StickerProvider:GetText Sticker is absent/, why: 'стікера немає в foxtrot_dev (фон dyn)' },
  { re: /OperationCanceledException|A task was canceled/, why: 'клієнт обірвав запит' },
];

const [cmd, ...rest] = process.argv.slice(2);
const opt = n => { const i = rest.indexOf(n); return i >= 0 ? rest[i + 1] : undefined; };

// ---------- час ----------
function tzOffsetMin(zone, date) { // скільки хвилин зона випереджає UTC у цей момент
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(date).map(x => [x.type, x.value]));
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - date.getTime()) / 60000;
}
function zonedToUtc(y, mo, d, h, mi, s, ms, zone) {
  const guess = new Date(Date.UTC(y, mo, d, h, mi, s, ms));
  return new Date(guess.getTime() - tzOffsetMin(zone, guess) * 60000);
}
function parseUserTime(str) { // «2026-12-08 10:00» — Київ; з Z або зсувом — як є
  if (!str) return null;
  if (/[zZ]|[+-]\d\d:?\d\d$/.test(str)) return new Date(str);
  const m = str.match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?$/);
  if (!m) throw new Error(`Не розумію час «${str}» — формат 2026-12-08 10:00 (Київ) або ISO`);
  return zonedToUtc(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0), 0, KYIV);
}
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
function parseDiscoverTime(s) { // «Dec 8, 2026 @ 10:54:49.183» у поясі браузера
  const m = s.match(/^(\w{3}) (\d{1,2}), (\d{4}) @ (\d\d):(\d\d):(\d\d)\.(\d{3})$/);
  return m ? zonedToUtc(+m[3], MONTHS[m[1]], +m[2], +m[4], +m[5], +m[6], +m[7], BROWSER_TZ) : null;
}
const kyiv = d => d.toLocaleString('uk-UA', { timeZone: KYIV, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

// ---------- url ----------
if (cmd === 'url') {
  const env = ENVS[opt('--env') || 'dyn'];
  if (!env) throw new Error('--env: dyn | stage | prod');
  const from = parseUserTime(opt('--from'));
  if (!from) throw new Error('--from обов\'язковий: час першої дії на стенді');
  const to = parseUserTime(opt('--to')) || new Date();
  const stand = opt('--stand');
  const kql = ['level:Error', stand && env.stand(stand), opt('--kql')].filter(Boolean).join(' and ');
  const q = s => `'${s.replace(/'/g, "!'")}'`; // rison
  const url = `${env.base}/app/discover#/?_g=(time:(from:${q(from.toISOString())},to:${q(to.toISOString())}))` +
    `&_a=(columns:!(${COLUMNS.join(',')}),dataSource:(dataViewId:'${env.view}',type:dataView),` +
    `query:(language:kuery,query:${q(kql)}),sort:!(!('@timestamp',desc)))`;
  console.log(`HOME: ${env.base}/app/home`);
  console.log(`URL:  ${url}`);
  console.log(`Період (Київ): ${kyiv(from)} — ${kyiv(to)} · KQL: ${kql}`);
  process.exit(0);
}

// ---------- parse ----------
if (cmd === 'parse') {
  const file = rest[0];
  if (!file || !fs.existsSync(file)) throw new Error('parse <файл з get_page_text>');
  const text = fs.readFileSync(file, 'utf8');
  const url = decodeURIComponent((text.match(/^URL: (.*)$/m) || [])[1] || '');
  const countM = text.match(/Documents \(\s*([\d,\s]+?)\s*\)/);
  const total = countM ? +countM[1].replace(/[,\s]/g, '') : null;
  const noResults = /No results match your search criteria/.test(text);
  const loading = !countM && !noResults;

  // рядки: «↵» відкриває рядок, клітинки — «↦ значення»; перші два «↦» порожні (вибір і дії)
  const body = text.split(/^𐘂𐘂$/m)[1] || text;
  const header = (body.match(/↦\n@timestamp\n([\s\S]*?)\n↵/) || [])[1];
  const cols = ['@timestamp', ...(header ? header.split(/\n?↦\n/).map(c => c.trim()).filter(Boolean) : COLUMNS)];
  const rows = [];
  for (const chunk of body.split(/^↵$/m).slice(1)) {
    // перед першим «↦» — порожньо, далі дві службові клітинки (вибір рядка й дії); порожні значення лишаються на місці
    const vals = chunk.split(/^↦$/m).map(c => c.trim()).slice(2);
    if (vals.length < 3 || !parseDiscoverTime(vals[0])) continue;
    const r = Object.fromEntries(cols.map((c, i) => [c, vals[i] ?? '']));
    r.utc = parseDiscoverTime(vals[0]);
    rows.push(r);
  }

  // групування: числа й значення в лапках — у плейсхолдери
  const norm = m => m.replace(/"[^"]*"/g, '"…"').replace(/\b[0-9a-f]{8}-[0-9a-f-]{27}\b/gi, '<guid>').replace(/\d+/g, 'N').slice(0, 160);
  const groups = new Map();
  for (const r of rows) {
    const k = `${r['fields.LogType'] || ''}|${norm(r.message || '')}`;
    if (!groups.has(k)) groups.set(k, { key: norm(r.message || ''), logType: r['fields.LogType'] || '', rows: [],
      noise: (NOISE.find(n => n.re.test(r.message || '')) || {}).why });
    groups.get(k).rows.push(r);
  }
  const list = [...groups.values()].sort((a, b) => (!!a.noise - !!b.noise) || b.rows.length - a.rows.length);

  const md = ['# Kibana: level Error', '',
    `Запит: ${(url.match(/query:'([^']*)'/) || [])[1] || '?'}`,
    `Період: ${(() => { const t = url.match(/from:'([^']+)',to:'([^']+)'/); return t ? `${kyiv(new Date(t[1]))} — ${kyiv(new Date(t[2]))} (Київ)` : '?'; })()}`,
    `Документів: ${noResults ? 0 : total ?? '?'}${total != null && total > rows.length ? ` — **розібрано лише ${rows.length}**: звузь період або погортай сторінки Discover` : ''}`,
    'Час нижче — київський (Discover показує на годину раніше, у поясі браузера). Доказ шукати за `_id`, не за часом.', ''];
  if (loading) md.push('**Сторінка ще вантажилась** (немає лічильника Documents) — зняти текст ще раз.', '');
  if (noResults) md.push('Помилок немає. Перевір позитивним контролем (той самий запит без фільтра стенда), що запит взагалі щось знаходить.', '');
  if (list.length) {
    md.push('## Групи', '', '| # | Помилка | Сервіс | К-сть | Перша — остання | Приклад `_id` / `_index` | Шлях | Висновок |', '|---|---|---|---|---|---|---|---|');
    list.forEach((g, i) => {
      const first = g.rows[g.rows.length - 1], last = g.rows[0];
      md.push(`| ${i + 1} | ${g.key.replace(/\|/g, '\\|')} | ${g.logType} | ${g.rows.length} | ${kyiv(first.utc)} — ${kyiv(last.utc)} | \`${last._id}\` / \`${last._index}\` | ${last['fields.RequestPath'] || '—'} | ${g.noise ? `фон: ${g.noise}` : '**розібрати: від MR?**'} |`);
    });
    md.push('', '## Усі документи', '', '| Час (Київ) | `_id` | `_index` | Сервіс | Повідомлення | Шлях |', '|---|---|---|---|---|---|');
    for (const r of rows) md.push(`| ${kyiv(r.utc)} | \`${r._id}\` | \`${r._index}\` | ${r['fields.LogType'] || ''} | ${(r.message || '').replace(/\|/g, '\\|').slice(0, 200)} | ${r['fields.RequestPath'] || ''} |`);
    md.push('', 'Повний документ зі стеком: `<kibana>/app/discover#/doc/<dataViewId>/<_index>?id=<_id>`.');
  }
  const out = opt('--out') || file.replace(/\.txt$/, '') + '.md';
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, md.join('\n') + '\n', 'utf8');
  const json = list.filter(g => !g.noise).map(g => ({ level: 'Error', message: g.key, count: g.rows.length, id: g.rows[0]._id, index: g.rows[0]._index, path: g.rows[0]['fields.RequestPath'] || undefined }));
  fs.writeFileSync(out.replace(/\.md$/, '.json'), JSON.stringify(json, null, 2), 'utf8');

  const real = list.filter(g => !g.noise);
  console.log(`Документів: ${total ?? '?'} · розібрано: ${rows.length} · груп: ${list.length} (не фон: ${real.length})`);
  for (const g of real) console.log(`  ${g.rows.length}× ${g.logType} — ${g.key.slice(0, 100)} — ${g.rows[0]._id}`);
  if (loading) console.log('  ! сторінка ще вантажилась — зняти текст ще раз');
  if (total != null && total > rows.length) console.log(`  ! розібрано ${rows.length} з ${total} — звузь період`);
  console.log(`→ ${out}`);
  process.exit(0);
}

console.error('Команди: url | parse. Див. шапку файла.');
process.exit(2);
