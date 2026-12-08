#!/usr/bin/env node
// Smoke стейджу після релізу — HTTP-шар: ключові сторінки й GET-ендпоінти сайту відповідають і віддають суть.
//
//   node qa-toolkit/smoke/smoke.js                       # стейдж https://s.foxtrot.com.ua, товар — свіжий з БД стейджу
//   node qa-toolkit/smoke/smoke.js --code 6906571        # конкретний товар
//   node qa-toolkit/smoke/smoke.js --out qa-toolkit/tasks/<KEY>/evidence/smoke-stage.md
//
// Лише GET, як звичайний відвідувач: нічого не додає в кошик і не оформлює. ~10 запитів з паузою —
// стейдж за Cloudflare, і сторінка перевірки «Just a moment» рахується як BLOCKED, а не як «сайт упав».
// Вихід: 0 — усе ОК, 1 — є повільні / застереження, 2 — є падіння або блокування.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const BASE = (opt('--base') || 'https://s.foxtrot.com.ua').replace(/\/$/, '');
const SLOW_MS = 3000;
const KYIV_CITY = 38044;
const toolkit = path.resolve(__dirname, '..');

// ---------- тестовий товар: свіжий «звичайний у наявності» з БД стейджу ----------
function pickProduct() {
  const env = { ...process.env, PYTHONIOENCODING: 'utf-8' };
  const code = opt('--code') || (() => {
    try {
      const out = execFileSync('python', [path.join(toolkit, 'testdata', 'find.py'), 'in-stock', '-t', 'stage', '-n', '1'], { encoding: 'utf8', env, timeout: 90000 });
      return out.split('\n').find(l => /^\d{5,}\t/.test(l))?.split('\t')[0];
    } catch { return null; }
  })() || '6906571';
  let classid, goodid;
  try {
    const out = execFileSync('python', [path.join(toolkit, 'db', 'pg.py'), `select classid, goodid from productcommonrelations where goodcode = ${+code}`], { encoding: 'utf8', env, timeout: 60000 });
    [classid, goodid] = (out.split('\n')[1] || '').split('\t');
  } catch { /* доставку тоді пропустимо */ }
  return { code, classid, goodid };
}

// ---------- перевірки ----------
const CHALLENGE = /Just a moment|Трохи зачекайте|Підтвердьте, що ви людина|cf-challenge|Performing security verification/i;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];

async function check(id, name, url, verify) {
  const t0 = Date.now();
  let status = 'FAIL', note = '', code = 0, finalUrl = url;
  try {
    const res = await fetch(BASE + url, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) qa-smoke', 'Accept-Language': 'uk' }, signal: AbortSignal.timeout(30000) });
    code = res.status; finalUrl = res.url.replace(BASE, '');
    const body = await res.text();
    if (CHALLENGE.test(body) || code === 429 || code === 403) { status = 'BLOCKED'; note = `Cloudflare / ${code} — не стан сайту; повторити пізніше`; }
    else if (code >= 400) { status = 'FAIL'; note = `HTTP ${code}`; }
    else { const r = verify(body, res); status = r === true ? 'OK' : 'FAIL'; note = r === true ? '' : r; }
  } catch (e) { note = e.name === 'TimeoutError' ? 'таймаут 30 с' : e.message; }
  const ms = Date.now() - t0;
  if (status === 'OK' && ms > SLOW_MS) { status = 'SLOW'; note = `${ms} мс > ${SLOW_MS}`; }
  results.push({ id, name, url, finalUrl, code, ms, status, note });
  console.log(`${status.padEnd(7)} ${id} ${name} — ${code || '—'} ${ms} мс${note ? ' · ' + note : ''}`);
  await sleep(700);
}

const has = (re, why) => body => re.test(body) || why;
const count = (re, min, why) => body => ((body.match(re) || []).length >= min) || `${why}: знайдено ${(body.match(re) || []).length}`;

(async () => {
  const p = pickProduct();
  console.log(`Smoke ${BASE} · товар ${p.code}${p.goodid ? ` (goodid ${p.goodid}, classid ${p.classid})` : ''}\n`);

  await check('H1', 'Головна', '/uk/', has(/<title>[^<]*ФОКСТРОТ/i, 'немає title ФОКСТРОТ'));
  await check('H2', 'Лістинг ноутбуків', '/uk/shop/noutbuki.html', count(/data-code="\d+"/g, 5, 'карток товарів < 5'));
  await check('H3', `ПДП через пошук за кодом ${p.code}`, `/uk/search?query=${p.code}`,
    body => !new RegExp(`data-code="${p.code}"`).test(body) ? 'на сторінці немає data-code товару (пошук не привів на ПДП?)'
      : !/data-price="[1-9]\d*"/.test(body) ? 'немає ціни data-price' : true);
  await check('H4', 'Пошук «iphone»', '/uk/search?query=iphone', count(/data-code="\d+"/g, 1, 'жодного товару в результатах'));
  if (p.goodid) await check('H5', 'Доставка в Київ (ПДП)', `/uk/product/delivery/${p.goodid}/${p.classid}/${KYIV_CITY}`, body => body.trim().length > 50 || 'порожня відповідь');
  await check('H6', 'Пошук міста «Київ»', `/uk/regionality/regioncities?query=${encodeURIComponent('Київ')}`, has(/Київ/, 'Київ не знайдено у відповіді'));
  await check('H7', 'Сторінка кошика', '/uk/cart.html', has(/<html/i, 'не HTML'));
  await check('H8', 'Акції', '/uk/actions', count(/\/uk\/actions\/\d+/g, 3, 'посилань на акції < 3'));
  await check('H9', 'Вхід / кабінет без сесії', '/uk/account', body => /<html/i.test(body) || 'не HTML');

  const bad = results.filter(r => r.status === 'FAIL' || r.status === 'BLOCKED');
  const slow = results.filter(r => r.status === 'SLOW');
  const verdict = results.some(r => r.status === 'FAIL') ? 'ПАДІННЯ' : bad.length ? 'ЗАБЛОКОВАНО Cloudflare' : slow.length ? 'OK, але повільно' : 'OK';
  const now = new Date().toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' });
  const md = [`# Smoke HTTP — ${BASE}`, '', `${now} (Київ) · товар ${p.code} · **${verdict}**`, '',
    '| # | Перевірка | Статус | HTTP | мс | Куди привело | Нотатка |', '|---|---|---|---|---|---|---|',
    ...results.map(r => `| ${r.id} | ${r.name} | ${r.status} | ${r.code || '—'} | ${r.ms} | ${r.finalUrl !== r.url ? r.finalUrl : ''} | ${r.note} |`), '',
    'Лише GET, як відвідувач без сесії: кошик, вхід і оформлення тут не змінюються — це UI-шар (`ui.spec.js`).'];
  const out = opt('--out') || path.join(__dirname, 'out', `smoke-${new Date().toISOString().slice(0, 10)}.md`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, md.join('\n') + '\n', 'utf8');
  console.log(`\n${verdict} · ${results.length} перевірок · FAIL ${results.filter(r => r.status === 'FAIL').length} · BLOCKED ${results.filter(r => r.status === 'BLOCKED').length} · SLOW ${slow.length}\n→ ${out}`);
  process.exit(results.some(r => r.status === 'FAIL') || bad.length ? 2 : slow.length ? 1 : 0);
})();
