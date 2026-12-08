#!/usr/bin/env node
// Чи готовий стенд до тестування задачі — до першого кейсу, щоб не заводити хибних багів.
//
//   node qa-toolkit/stand-check/check.js CMS-28449
//
// Читає tasks/<KEY>/stand-check/facts.json (зібране в браузері: GitLab, Jenkins, доступність стенда),
// сам перевіряє БД стенда (pg.py) і накатаний SQL (tasks/<KEY>/sql/applied.md),
// пише tasks/<KEY>/stand-check/stand-check.md. Вихід: 0 — можна тестувати, 1 — є застереження, 2 — стоп.
// Як збирати facts.json — README.md поруч.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const key = process.argv[2];
if (!key) { console.error('Використання: check.js <KEY>'); process.exit(2); }
const toolkit = path.resolve(__dirname, '..');
const taskDir = [key, path.join(toolkit, 'tasks', key), path.join(toolkit, 'tasks', '_done', key)]
  .find(d => fs.existsSync(path.join(d, 'stand-check', 'facts.json'))) || path.join(toolkit, 'tasks', key);
const factsFile = path.join(taskDir, 'stand-check', 'facts.json');
if (!fs.existsSync(factsFile)) { console.error(`Немає ${factsFile} — спершу зібрати факти (README.md)`); process.exit(2); }
const f = JSON.parse(fs.readFileSync(factsFile, 'utf8'));

// Репозиторій → параметри Jenkins deploy-dyn-env-paralell
const JENKINS = {
  'foxtrot-site':         { branch: 'SITE',         deploy: 'DEPLOY_SITE' },
  'foxtrot-api-main':     { branch: 'API_MAIN',     deploy: 'DEPLOY_API_MAIN' },
  'foxtrot-api-catalog':  { branch: 'API_CATALOG',  deploy: 'DEPLOY_API_CATALOG' },
  'foxtrot-api-cms':      { branch: 'API_CMS',      deploy: 'DEPLOY_API_CMS' },
  'foxtrot-api-exchange': { branch: 'API_EXCHANGE', deploy: 'DEPLOY_API_EXCHANGE' },
  'foxtrot-api':          { branch: 'API',          deploy: 'DEPLOY_API' },
  'foxtrot-macaron':      { branch: 'MACARON',      deploy: 'DEPLOY_MACARON' },
  'foxtrot-seller':       { branch: 'SELLER',       deploy: null },
  // спільна бібліотека: гілка задається окремо для кожного API
  'foxtrot-common':       { branch: ['API_MAIN_COMMON', 'API_CATALOG_COMMON', 'API_CMS_COMMON', 'API_EXCHANGE_COMMON', 'API_COMMON'], deploy: null },
};
const MERGE_MASTER = /^Merge (remote-tracking )?branch '(origin\/)?master'/;

const res = []; // {lvl: ok|warn|stop|info, area, text}
const add = (lvl, area, text) => res.push({ lvl, area, text });
const s8 = x => (x || '').slice(0, 8);
const same = (a, b) => !!a && !!b && (a.startsWith(b) || b.startsWith(a)); // SHA різної довжини
const param = (b, name) => name.startsWith('DEPLOY_') ? !(b.notDeployed || []).includes(name.slice(7)) : (b.branches || {})[name] || 'master';
const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 90 ? `${m} хв тому` : m < 2880 ? `${Math.round(m / 60)} год тому` : `${Math.round(m / 1440)} дн тому`; };
const fmt = iso => new Date(iso).toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

// ---------- 1. Стенд і середовище ----------
const st = f.standStatus || {};
if (st.reachable === true) add('ok', 'Стенд', `${f.stand}.foxtrot.cloud відповідає${st.note ? ` (${st.note})` : ''}`);
else if (st.reachable === false) add('stop', 'Стенд', `${f.stand}.foxtrot.cloud не відкривається у Work Chrome${st.note ? ` — ${st.note}` : ''}. ` +
  (f.kibana?.reachable === false ? 'dyn Kibana теж лежить — схоже, середовища вимкнені (вечір / cron-env-dyn-start); спершу перевірити, що це Work Chrome.'
    : f.jenkins?.latest?.result === 'BUILDING' ? `Kibana жива, іде збірка #${f.jenkins.latest.n} — стенд, найпевніше, перевикладається; перевірити після неї.`
    : 'Kibana жива — дивитись останню збірку й поди стенда.'));
else add('warn', 'Стенд', 'доступність стенда не перевірена (standStatus.reachable)');
if (f.kibana?.reachable === false && st.reachable !== false) add('warn', 'Kibana', 'dyn Kibana не відповідає (пробував http://?) — логи до звіту зняти не вийде');

let db;
try {
  const out = execFileSync('python', [path.join(toolkit, 'db', 'pg.py'), '-t', 'dev', 'select now()'],
    { encoding: 'utf8', timeout: 30000, env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, stdio: ['ignore', 'pipe', 'pipe'] });
  db = /\d{4}-\d\d-\d\d/.test(out);
} catch (e) { db = false; }
if (db) add('ok', 'БД', 'foxtrot_dev відповідає (pg.py -t dev)');
else add('stop', 'БД', 'foxtrot_dev не відповідає — стенд висітиме (RDS зупинений? cron-env-dyn-start пропустив RDS у стані stopping)');

// ---------- 2. Jenkins ----------
// facts.jenkins = вивід jenkins-snippet.js: { latest, deployed?, failed[], errors[], oldestKept }
const jk = f.jenkins;
const latest = jk?.latest;
// те, що реально крутиться на стенді: остання SUCCESS (сама latest, якщо вона успішна)
const deployed = latest?.result === 'SUCCESS' ? latest : jk?.deployed;
// що тестували востаннє: facts.lastTestedRevs або runs[-1].revs з run.json (run-report)
const lastRevs = f.lastTestedRevs || (() => {
  const p = path.join(taskDir, 'run.json');
  if (!fs.existsSync(p)) return {};
  const runs = JSON.parse(fs.readFileSync(p, 'utf8')).runs || [];
  return [...runs].reverse().find(r => r.revs)?.revs || {};
})();
if (!latest) add('warn', 'Jenkins', 'дані Jenkins не зібрані — версію на стенді не звірити');
else {
  const errs = (jk.errors || []).length ? `\n  ${jk.errors.join('\n  ')}` : '';
  if (latest.result === 'BUILDING') add('warn', 'Jenkins', `іде збірка #${latest.n} (старт ${fmt(latest.start)}) — коли стане SUCCESS, код на стенді зміниться; тестувати після неї`);
  else if (latest.result === 'FAILURE') add('stop', 'Jenkins', `остання збірка #${latest.n} — FAILURE (${fmt(latest.start)}): на стенді старий код, новий не задеплоєно${errs}`);
  else if (latest.result === 'ABORTED') add('warn', 'Jenkins', `остання збірка #${latest.n} — ABORTED`);
  else if (latest.result === 'SUCCESS') add('ok', 'Jenkins', `на стенді — #${latest.n} SUCCESS, ${fmt(latest.start)} (${ago(latest.start)})`);
  const failedBefore = (jk.failed || []).filter(n => n !== latest.n);
  if (failedBefore.length) add('info', 'Jenkins', `після останньої успішної впали: ${failedBefore.map(n => `#${n}`).join(', ')}${latest.result === 'FAILURE' ? '' : errs}`);
  if (latest.result !== 'SUCCESS') {
    if (jk.deployed) add('info', 'Jenkins', `на стенді зараз — #${jk.deployed.n} SUCCESS, ${fmt(jk.deployed.start)} (${ago(jk.deployed.start)})`);
    else add('info', 'Jenkins', `успішної збірки стенда в історії Jenkins немає (job тримає збірки від #${jk.oldestKept}) — ` +
      (Object.keys(lastRevs).length ? 'що на стенді, беру з останнього прогону (lastTestedRevs)' : 'що на стенді, невідомо'));
  }
}

// ---------- 3. MR: гілка, коміт, мітки ----------
function compare(mr, have, where) { // have — SHA на стенді; where — звідки відомо
  if (same(have, mr.sha)) return add('ok', mr.ref, `${where}: головний коміт MR ${s8(mr.sha)}`);
  const idx = (mr.commits || []).findIndex(c => same(c.sha, have));
  const newer = idx > 0 ? mr.commits.slice(0, idx) : null;
  if (newer && newer.every(c => MERGE_MASTER.test(c.title)))
    add('warn', mr.ref, `${where}: ${s8(have)}; у MR новіше лише злиття master (${newer.map(c => s8(c.sha)).join(', ')}) — код задачі той самий, master підтягнувся`);
  else if (newer)
    add('stop', mr.ref, `${where}: ${s8(have)}; у MR нові коміти задачі: ${newer.filter(c => !MERGE_MASTER.test(c.title)).map(c => `${s8(c.sha)} «${c.title}»`).join('; ')}`);
  else add('stop', mr.ref, `${where}: ${s8(have)}, MR на ${s8(mr.sha)} — коміта стенда немає серед останніх комітів MR`);
}
const appliedSql = (() => { const p = path.join(taskDir, 'sql', 'applied.md'); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; })();
for (const mr of f.mrs || []) {
  const area = mr.ref;
  const map = JENKINS[mr.repo];
  if (mr.state && mr.state !== 'opened') add('info', area, `MR у стані ${mr.state}`);
  if (!map) add('warn', area, `репозиторій ${mr.repo} не розгортається через deploy-dyn-env-paralell — звірити вручну`);
  else if (deployed) {
    const branchParams = [].concat(map.branch);
    const branches = branchParams.map(p => param(deployed, p));
    if (!branches.some(b => b === mr.branch))
      add('stop', area, `на стенді гілка ${branchParams.map((p, i) => `${p}=${branches[i]}`).join(', ')}, а MR — ${mr.branch}`);
    else {
      if (mr.repo === 'foxtrot-common') {
        const other = branchParams.filter((p, i) => branches[i] !== mr.branch);
        if (other.length) add('warn', area, `common з гілки MR лише для частини API; на master: ${other.join(', ')}`);
      }
      if (map.deploy && !param(deployed, map.deploy)) add('warn', area, `${map.deploy}=false — сервіс у збірці #${deployed.n} не перевикладався`);
      const have = deployed.revs?.[mr.repo];
      if (have) compare(mr, have, `стенд (#${deployed.n})`);
      else add('warn', area, `у збірці #${deployed.n} немає ревізії ${mr.repo}`);
    }
  } else if (lastRevs[mr.repo]) compare(mr, lastRevs[mr.repo], 'стенд за останнім прогоном');
  else add('warn', area, 'який коміт на стенді — невідомо (немає успішної збірки в Jenkins і lastTestedRevs)');
  if (latest && latest.result !== 'SUCCESS' && latest.revs?.[mr.repo]) add('info', area, `збірка #${latest.n} (${latest.result}) бере ${s8(latest.revs[mr.repo])}${same(latest.revs[mr.repo], mr.sha) ? ' = головний коміт MR' : ` ≠ MR ${s8(mr.sha)}`}`);

  const L = mr.labels || [];
  if (L.includes('Db_changed')) {
    const hit = appliedSql && (appliedSql.includes(mr.ref) || appliedSql.includes(key) || (f.devKeys || []).some(k => appliedSql.includes(k)));
    add(hit ? 'ok' : 'stop', area, hit ? 'Db_changed — SQL відмічено в sql/applied.md' :
      'Db_changed — SQL з MR не відмічено в sql/applied.md: без нього «не працює» не баг. Накат — з дозволу Ярослава (pg.py -t dev --write); стікерам потрібен рестарт');
  }
  if (L.includes('Conf_changed')) add('warn', area, 'Conf_changed — потрібна зміна конфігу стенда; уточнити в розробника/девопса, що застосовано');
  if (L.includes('NuGet_changed')) {
    const b = deployed || latest;
    if (!b) add('warn', area, 'NuGet_changed — потрібен повний ребілд; чи був він — невідомо (немає даних Jenkins)');
    else {
      const off = (b.notDeployed || []).map(x => 'DEPLOY_' + x);
      add(off.length ? 'warn' : 'ok', area, `NuGet_changed — потрібен повний ребілд; у #${b.n}${b === deployed ? '' : ` (${b.result})`} ` +
        (off.length ? `не перевикладались: ${off.join(', ')}` : 'перевикладено всі сервіси'));
    }
  }
  if (L.includes('Need_Fix') || L.includes('Code_Review_Failed')) add('warn', area, `мітка ${L.filter(l => /Need_Fix|Code_Review_Failed/.test(l)).join(', ')} — розробник ще не здав фікс?`);
  if (!L.includes('On_Testing') && !L.includes('QA_Approved')) add('warn', area, `немає мітки On_Testing (є: ${L.join(', ') || '—'})`);
}

// ---------- 4. Відносно останнього прогону ----------
for (const mr of f.mrs || []) {
  if (!deployed) break; // без успішної збірки стенд уже порівняно з lastTestedRevs у блоці 3
  const was = lastRevs[mr.repo];
  if (!was || same(was, mr.sha)) continue;
  const idx = (mr.commits || []).findIndex(c => same(c.sha, was));
  const newer = idx > 0 ? mr.commits.slice(0, idx) : null;
  const own = newer ? newer.filter(c => !MERGE_MASTER.test(c.title)) : null;
  add('info', mr.ref, newer ? (own.length ? `з останнього прогону (${s8(was)}) нові коміти задачі: ${own.map(c => `«${c.title}»`).join('; ')} — ретест того, що вони зачіпають`
    : `з останнього прогону (${s8(was)}) лише злиття master — достатньо smoke`) : `останній прогін був на ${s8(was)}, зараз MR на ${s8(mr.sha)}`);
}

// ---------- вердикт ----------
const has = l => res.some(r => r.lvl === l);
const verdict = has('stop') ? 'СТОП — тестувати рано' : has('warn') ? 'Можна, але з застереженнями' : 'Стенд готовий';
const icon = { ok: '✓', warn: '⚠', stop: '✗', info: '·' };
const md = [`# ${key} — перевірка стенда ${f.stand}`, '',
  `Факти зібрано: ${fmt(f.collectedAt || fs.statSync(factsFile).mtime.toISOString())} · перевірено: ${fmt(new Date().toISOString())}`, '',
  `**${verdict}**`, ''];
for (const lvl of ['stop', 'warn', 'ok', 'info']) for (const r of res.filter(r => r.lvl === lvl)) md.push(`- ${icon[lvl]} **${r.area}** — ${r.text}`);
md.push('');
fs.writeFileSync(path.join(taskDir, 'stand-check', 'stand-check.md'), md.join('\n'), 'utf8');
console.log(md.join('\n'));
process.exit(has('stop') ? 2 : has('warn') ? 1 : 0);
