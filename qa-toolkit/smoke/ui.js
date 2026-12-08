#!/usr/bin/env node
// Smoke стейджу після релізу — UI-шар: 4 шляхи покупця в headless Chromium, без входу.
//
//   node qa-toolkit/smoke/ui.js                         # товар — свіжий «в наявності» з БД стейджу
//   node qa-toolkit/smoke/ui.js --code 6906571 --out qa-toolkit/tasks/<KEY>/evidence/smoke-ui
//   node qa-toolkit/smoke/ui.js --headed               # дивитись очима
//
// U1 головна → пошук з поля в шапці (#quick-search нової шапки) → є товари
// U2 лістинг ноутбуків → перша картка → ПДП з ціною
// U3 ПДП → «Купити» → пре-кошик з товаром → закрити кнопкою [data-close-add-popup]
// U4 кошик містить товар → «Оформити замовлення» → чекаут: контакти, доставка, оплата. СТОП — нічого не заповнює,
//    замовлення не створює (без входу далі однаково лише SMS-код).
// На кожному кроці: кадр, помилки консолі, відповіді 5xx. Cloudflare-перевірка = BLOCKED, не FAIL.
// Вихід: 0 — OK, 1 — є помилки консолі / повільно, 2 — FAIL або BLOCKED.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require(path.resolve(__dirname, '..', '..', 'node_modules', 'playwright'));

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const BASE = (opt('--base') || 'https://s.foxtrot.com.ua').replace(/\/$/, '');
const OUT = path.resolve(opt('--out') || path.join(__dirname, 'out', `ui-${new Date().toISOString().slice(0, 10)}`));
const SLOW_MS = 8000;
const CHALLENGE = /Just a moment|Трохи зачекайте|Підтвердьте, що ви людина|Performing security verification/i;
// фон стейджу, що є на кожній сторінці й не про реліз — не рахувати
// Відомий фон, що є й на проді (звірено) — у звіт іде з позначкою «відомо», статус кроку не псує.
// Додаючи рядок, перевір той самий запит на www.foxtrot.com.ua і впиши дату.
const KNOWN = [
  [/404 GET \/dist\/new\/css\/icon-font\/icon-fox\.(ttf|woff2?)/, 'є й на проді (08.12.2026)'],
];
const NOISE = /googletagmanager|google-analytics|google\.com\/rmkt|doubleclick|facebook|tiktok|hotjar|clarity|requestStorageAccess|ERR_BLOCKED_BY_CLIENT|Failed to load resource.*(tags|collect)/i;

// Кандидати — з БД стейджу, але «видимий у БД» ≠ «є на сайті» (індекс пошуку відстає, ПДП редіректить на
// лістинг). Тому беремо 5 і лишаємо перший, у якого пошук за кодом веде на ПДП саме цього товару.
async function pickCode() {
  if (opt('--code')) return opt('--code');
  let codes = [];
  try {
    const out = execFileSync('python', [path.resolve(__dirname, '..', 'testdata', 'find.py'), 'in-stock', '-t', 'stage', '-n', '5'],
      { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, timeout: 90000 });
    codes = out.split('\n').filter(l => /^\d{5,}\t/.test(l)).map(l => l.split('\t')[0]);
  } catch { /* БД недоступна — запасний товар */ }
  for (const c of codes) {
    try {
      const r = await fetch(`${BASE}/uk/search?query=${c}`, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
      const body = await r.text();
      if (/\/uk\/shop\/[^/]+\.html$/.test(new URL(r.url).pathname) && body.includes(`data-code="${c}"`) && !body.includes('Знайдено по запиту')) return c;
      console.log(`  кандидат ${c}: пошук не веде на його ПДП — пропускаю`);
    } catch { /* наступний */ }
  }
  return '6906571';
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const code = await pickCode();
  const browser = await chromium.launch({ headless: !args.includes('--headed') });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'uk-UA' });
  const page = await ctx.newPage();
  let bucket = { console: [], http: [] };
  page.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text()) && !/^Failed to load resource: the server responded with a status of 4/.test(m.text())) bucket.console.push(m.text().slice(0, 200)); });
  page.on('pageerror', e => bucket.console.push('pageerror: ' + e.message.slice(0, 200)));
  // 4xx свого домену — у деталі з адресою (саме по собі «Failed to load resource: 404» нічого не каже); 5xx — FAIL кроку
  page.on('response', r => { if (r.status() >= 400 && r.status() < 500 && r.url().startsWith(BASE)) bucket.console.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  page.on('response', r => { if (r.status() >= 500) bucket.http.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });

  const results = [];
  async function step(id, name, fn) {
    bucket = { console: [], http: [] };
    const t0 = Date.now();
    let status = 'OK', note = '';
    try {
      const r = await fn();
      if (r !== true) { status = 'FAIL'; note = r; }
    } catch (e) { status = 'FAIL'; note = e.message.split('\n')[0].slice(0, 200); }
    const body = await page.content().catch(() => '');
    if (CHALLENGE.test(body)) { status = 'BLOCKED'; note = 'Cloudflare-перевірка — не стан сайту'; }
    const ms = Date.now() - t0;
    if (status === 'OK' && bucket.http.length) { status = 'FAIL'; note = `5xx: ${bucket.http.join('; ')}`; }
    const known = bucket.console.filter(c => KNOWN.some(([re]) => re.test(c)));
    bucket.console = bucket.console.map(c => { const k = KNOWN.find(([re]) => re.test(c)); return k ? `${c} — відомо, ${k[1]}` : c; });
    const fresh = bucket.console.length - known.length;
    if (status === 'OK' && fresh) { status = 'WARN'; note = `консоль: ${fresh}${known.length ? ` (+${known.length} відомих)` : ''}`; }
    else if (status === 'OK' && known.length) { note = `відомих: ${known.length}`; }
    if (status === 'OK' && ms > SLOW_MS) { status = 'SLOW'; note = `${ms} мс`; }
    const shot = path.join(OUT, `${id}.png`);
    await page.screenshot({ path: shot }).catch(() => {});
    results.push({ id, name, status, ms, note, url: page.url().replace(BASE, ''), shot, console: bucket.console, http: bucket.http });
    console.log(`${status.padEnd(7)} ${id} ${name} — ${ms} мс${note ? ' · ' + note : ''}`);
  }
  const go = url => page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 45000 });

  console.log(`UI smoke ${BASE} · товар ${code} · кадри → ${OUT}\n`);

  await step('U1', 'Головна → пошук «iphone»', async () => {
    await go('/uk/');
    // два шаблони шапки: нова (головна) — #quick-search, стара (лістинг, ПДП) — #searchInput
    const box = page.locator('#quick-search:visible, #searchInput:visible').first();
    await box.fill('iphone');
    await box.press('Enter');
    await page.waitForURL(/search|shop/, { timeout: 20000 });
    await page.locator('[data-add-to-cart], .card').first().waitFor({ timeout: 20000 });
    return (await page.locator('button[data-add-to-cart]').count()) > 0 || 'немає жодної кнопки «Купити» в результатах';
  });

  await step('U2', 'Лістинг ноутбуків → перша картка → ПДП', async () => {
    await go('/uk/shop/noutbuki.html');
    const link = page.locator('a:has(> .product-card__title)').first();
    await link.waitFor({ timeout: 20000 });
    await Promise.all([page.waitForURL(u => u.pathname !== '/uk/shop/noutbuki.html', { timeout: 20000 }), link.click()]);
    await page.locator('button.pdp-buy-main-buy-button:visible').first().waitFor({ timeout: 20000 });
    return /data-price="[1-9]/.test(await page.content()) || 'на ПДП немає ціни';
  });

  await step('U3', `ПДП ${code} → «Купити» → пре-кошик`, async () => {
    await go(`/uk/search?query=${code}`);
    await page.waitForLoadState('load', { timeout: 30000 }).catch(() => {});
    const buy = page.locator(`button.pdp-buy-main-buy-button[name="buyButton-${code}"]:visible`).first();
    if (!(await buy.count())) return `на ПДП немає видимої кнопки «Купити» для ${code} (немає в наявності / інший шаблон?)`;
    await buy.click({ timeout: 20000 });
    // обробник «Купити» підвішується скриптом після load — ранній клік губиться; повторюємо один раз
    const popup = page.locator('#cartPopup');
    if (!(await popup.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false))) {
      await buy.click({ timeout: 10000 });
      await popup.waitFor({ state: 'visible', timeout: 15000 });
    }
    await page.waitForTimeout(3000); // пізня відповідь (подарунки, послуги) перемальовує попап
    const ok = await page.locator('#cartPopup').isVisible();
    await page.locator('#cartPopup [data-close-add-popup]').first().click().catch(() => {});
    return ok || 'пре-кошик не відкрився';
  });

  await step('U4', 'Кошик → «Оформити замовлення» → чекаут (без заповнення)', async () => {
    await go('/uk/cart.html');
    await page.waitForLoadState('load', { timeout: 30000 }).catch(() => {});
    if (!(await page.locator('#checkoutButton').count())) return 'кошик порожній — «Оформити замовлення» немає (U3 не додав товар?)';
    if (!(await page.content()).includes(code)) return `товару ${code} немає в кошику`;
    await Promise.all([page.waitForURL(/checkout/, { timeout: 30000 }), page.locator('#checkoutButton').click()]);
    // гостю зверху відкривається вікно входу «Контактна інформація» (телефон / Google / Apple / QR), форма — під ним
    await page.locator('[name="auth-phone-input"]:visible, #auth-phone-input:visible, input[name="Phone"]:visible').first().waitFor({ timeout: 20000 });
    const text = await page.locator('body').innerText();
    const missing = [['Доставка', /Доставка/], ['Спосіб оплати', /оплат/i], ['Ваш товар', /Ваш товар/]].filter(([, re]) => !re.test(text)).map(([w]) => w);
    return missing.length ? `на чекауті немає блоку: ${missing.join(', ')}` : true;
  });

  await browser.close();

  const fail = results.filter(r => r.status === 'FAIL' || r.status === 'BLOCKED');
  const warn = results.filter(r => r.status === 'WARN' || r.status === 'SLOW');
  const verdict = results.some(r => r.status === 'FAIL') ? 'ПАДІННЯ' : fail.length ? 'ЗАБЛОКОВАНО Cloudflare' : warn.length ? 'OK із зауваженнями' : 'OK';
  const now = new Date().toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' });
  const md = [`# Smoke UI — ${BASE}`, '', `${now} (Київ) · headless Chromium 1440×900, без входу · товар ${code} · **${verdict}**`, '',
    '| # | Шлях | Статус | мс | Де закінчив | Нотатка | Кадр |', '|---|---|---|---|---|---|---|',
    ...results.map(r => `| ${r.id} | ${r.name} | ${r.status} | ${r.ms} | ${r.url} | ${r.note} | ${path.basename(r.shot)} |`), '',
    ...results.filter(r => r.console.length || r.http.length).flatMap(r => [`## ${r.id}: деталі`, ...r.http.map(h => `- ${h}`), ...r.console.map(c => `- консоль: ${c}`), '']),
    'Емуляція: лише Chromium, одна десктопна ширина, гість. Оформлення не відправлялось — кошик гостя лишився з товаром у cookie цього прогону.'];
  fs.writeFileSync(path.join(OUT, 'smoke-ui.md'), md.join('\n') + '\n', 'utf8');
  console.log(`\n${verdict} · FAIL ${results.filter(r => r.status === 'FAIL').length} · BLOCKED ${results.filter(r => r.status === 'BLOCKED').length} · WARN/SLOW ${warn.length}\n→ ${path.join(OUT, 'smoke-ui.md')}`);
  process.exit(results.some(r => r.status === 'FAIL') || fail.length ? 2 : warn.length ? 1 : 0);
})();
