#!/usr/bin/env node
/**
 * Перевірка readonly-guard: `node .claude/hooks/readonly-guard.test.js`
 *
 * Кейси навмисно містять рядки на кшталт "gh pr comment" як ДАНІ. Якщо хук
 * почне блокувати сам запуск цього файлу — значить, прив'язку до позиції
 * команди зламали, і це рівно та регресія, яку тест ловить.
 */

'use strict';

const { execFileSync } = require('child_process');
const path = require('path');

const fs = require('fs');
const os = require('os');
const GUARD = path.join(__dirname, 'readonly-guard.js');
// Тести мають свій стан вкладок — не засмічують робочий .state/tabs.json фейковими вкладками.
const STATE = path.join(os.tmpdir(), `readonly-guard-test-${process.pid}.json`);
process.on('exit', () => { try { fs.unlinkSync(STATE); } catch {} });
const Q_JS = fs.readFileSync(path.join(__dirname, '..', '..', 'qa-toolkit', 'kibana', 'q.js'), 'utf8');

/** Повертає permissionDecision або 'pass', якщо хук не втрутився. */
function ask(toolName, toolInput) {
  const out = execFileSync(process.execPath, [GUARD], {
    input: JSON.stringify({ tool_name: toolName, tool_input: toolInput }),
    encoding: 'utf8',
    env: { ...process.env, READONLY_GUARD_STATE: STATE },
  });
  if (!out.trim()) return 'pass';
  return JSON.parse(out).hookSpecificOutput.permissionDecision;
}

const chrome = (t) => `mcp__claude-in-chrome__${t}`;
const bash = (command) => ask('Bash', { command });

const cases = [];
const expect = (name, actual, wanted) => cases.push({ name, actual, wanted });

// ── вкладки: спершу навчаємо хук, де яка ──────────────────────────────────
ask(chrome('navigate'), { url: 'https://jira.entri.com.ua/browse/CMS-27643', tabId: 7 });
ask(chrome('navigate'), { url: 'https://yaroslav.foxtrot.cloud/uk/shop/mobilnye_telefony.html', tabId: 9 });
ask(chrome('navigate'), { url: 'http://foxtrot01-dev-dyn-kibana-g.foxtrot.cloud/app/discover', tabId: 3 });
ask(chrome('navigate'), { url: 'https://git.foxtrot.ua/new-cms-foxtrot/evinent/foxtrot-site/-/merge_requests/1', tabId: 5 });

// ── Jira / GitLab: читання вільне, взаємодія питається, запис заборонений ──
expect('read_page у Jira', ask(chrome('read_page'), { tabId: 7 }), 'pass');
expect('get_page_text у Jira', ask(chrome('get_page_text'), { tabId: 7 }), 'pass');
expect('клік у Jira', ask(chrome('computer'), { tabId: 7, action: 'left_click' }), 'ask');
expect('вкладення в Jira', ask(chrome('file_upload'), { tabId: 7 }), 'deny');
expect('JS у Jira', ask(chrome('javascript_tool'), { tabId: 7, code: '1' }), 'deny');
expect('клік у GitLab', ask(chrome('computer'), { tabId: 5, action: 'left_click' }), 'ask');

// ── Kibana всередині foxtrot.cloud не має провалюватись у дозволені ────────
expect('запит у Kibana', ask(chrome('form_input'), { tabId: 3, value: 'level:Error' }), 'ask');
expect('JS у Kibana', ask(chrome('javascript_tool'), { tabId: 3, code: '1' }), 'deny');

// ── стенд продукту: працюємо без перешкод ─────────────────────────────────
expect('клік на стенді', ask(chrome('computer'), { tabId: 9, action: 'left_click' }), 'pass');
expect('JS на стенді', ask(chrome('javascript_tool'), { tabId: 9, code: '1' }), 'pass');
expect('навігація на стенд', ask(chrome('navigate'), { url: 'https://www.foxtrot.com.ua/', tabId: 11 }), 'pass');
expect('невідома вкладка', ask(chrome('computer'), { tabId: 404, action: 'left_click' }), 'pass');

// ── Bash: мутації в бік чужих систем ──────────────────────────────────────
expect('gh коментар до PR', bash('gh' + ' pr comment 42 --repo github.com/a/b --body x'), 'deny');
expect('glab нотатка до MR', bash('glab' + ' mr note 5 -R git.foxtrot.ua/x/y'), 'deny');
expect('POST у Jira', bash('curl -X POST https://jira.entri.com.ua/rest/api/2/issue -d @c.json'), 'deny');
expect('GET у Jira', bash('curl https://jira.entri.com.ua/browse/CMS-1'), 'pass');
expect('POST на стенд', bash('curl -X POST https://yaroslav.foxtrot.cloud/api/cart -d id=1'), 'pass');
expect('git status', bash('git status --short'), 'pass');

// ── Kibana: пошук через console proxy — читання, решта POST — ні ──────────
const KB = 'http://foxtrot01-dev-dyn-kibana-g.foxtrot.cloud';
const kq = (q, extra = '') => bash(`curl -s -X POST -H 'kbn-xsrf: x' "${KB}/api/console/proxy?${q}" ${extra}`);
expect('Kibana _count', kq('path=logstash-*/_count&method=GET'), 'pass');
expect('Kibana _search з тілом', kq('path=logstash-*%2C-logstash9-*/_search&method=POST', `-H 'Content-Type: application/json' -d '{"size":1}'`), 'pass');
expect('Kibana _search ?size', kq('path=logstash-*/_search?size=5&method=GET'), 'pass');
expect('Kibana _doc за id', kq('path=logstash-2026.12.15/_doc/AbC-12_x&method=GET'), 'pass');
expect('Kibana _mapping', kq('path=logstash-*/_mapping&method=GET'), 'pass');
expect('Kibana _doc PUT', kq('path=logstash-x/_doc/1&method=PUT', `-d '{}'`), 'deny');
expect('Kibana _mapping POST', kq('path=logstash-*/_mapping&method=POST'), 'deny');
expect('Kibana _delete_by_query', kq('path=logstash-*/_delete_by_query&method=POST', `-d '{}'`), 'deny');
expect('Kibana _bulk', kq('path=_bulk&method=POST', `-d @x`), 'deny');
expect('Kibana _security', kq('path=_security/api_key&method=GET'), 'deny');
expect('Kibana зайвий параметр', kq('path=logstash-*/_count&method=GET&x=1'), 'deny');
expect('Kibana saved_objects', bash(`curl -X POST "${KB}/api/saved_objects/search" -d '{}'`), 'deny');
expect('Kibana URL у змінній', bash(`B=${KB}; curl -X POST "$B/api/console/proxy?path=logstash-*/_count&method=GET"`), 'deny');
expect('Kibana пошук + запис', bash(`curl -X POST "${KB}/api/console/proxy?path=logstash-*/_count&method=GET" && curl -X POST "${KB}/api/data_views/data_view" -d '{}'`), 'deny');
expect('Kibana два URL в одному curl', bash(`curl -X POST "${KB}/api/console/proxy?path=logstash-*/_count&method=GET" "${KB}/api/data_views/data_view" -d '{}'`), 'deny');
expect('Kibana --next', bash(`curl -X POST "${KB}/api/console/proxy?path=logstash-*/_count&method=GET" --next -X DELETE x`), 'deny');
expect('Kibana -d після URL з &', bash(`curl "${KB}/api/saved_objects/x?a=1&b=2" -d '{}'`), 'deny');
expect('Jira -d після URL з &', bash(`curl "https://jira.entri.com.ua/rest/api/2/issue?a=1&b=2" -d @c.json`), 'deny');
expect('playwright', bash('npx playwright test'), 'pass');

// ── головна регресія: шаблон як ДАНІ, а не як команда ─────────────────────
expect('grep по шаблону', bash('grep -rn "gh' + ' pr comment" CLAUDE.md'), 'pass');
expect('echo з шаблоном', bash('echo \'{"cmd":"gh' + ' pr create"}\' > /tmp/x.json'), 'pass');
expect('шлях із назвою jira', bash('cat qa-toolkit/tasks/CMS-1/jira.entri.com.ua.txt'), 'pass');

// ── PowerShell: на Windows це основний шелл, і він теж має бути закритий ──
const ps = (command) => ask('PowerShell', { command });

expect('PS POST у Jira', ps('Invoke-RestMethod -Uri https://jira.entri.com.ua/rest/api/2/issue -Method POST -Body $b'), 'deny');
expect('PS з тілом у GitLab', ps('Invoke-WebRequest https://git.foxtrot.ua/api/v4/notes -Body $n'), 'deny');
expect('PS GET у Jira', ps('Invoke-RestMethod https://jira.entri.com.ua/browse/CMS-1'), 'pass');
expect('PS POST на стенд', ps('Invoke-RestMethod https://yaroslav.foxtrot.cloud/api -Method POST'), 'pass');
expect('PS читання файлу', ps('Get-Content qa-toolkit/README.md'), 'pass');
expect('PS шаблон у тексті', ps('Select-String -Pattern "-Method POST" CLAUDE.md'), 'pass');

// ── MCP зовнішніх систем: охорона стоїть наперед, ще до конектора ─────────
expect('MCP створює задачу', ask('mcp__atlassian__createJiraIssue', {}), 'deny');
expect('MCP коментує', ask('mcp__atlassian__addCommentToJiraIssue', {}), 'deny');
expect('MCP міняє статус', ask('mcp__jira__transition_issue', {}), 'deny');
expect('MCP мержить MR', ask('mcp__gitlab__merge_merge_request', {}), 'deny');
expect('MCP читає задачу', ask('mcp__atlassian__getJiraIssue', {}), 'pass');
expect('MCP шукає', ask('mcp__atlassian__searchJiraIssuesUsingJql', {}), 'pass');
expect('MCP список MR', ask('mcp__gitlab__list_merge_requests', {}), 'pass');
expect('чужий MCP не чіпаємо', ask('mcp__dataviz__render_chart', {}), 'pass');

// ── Kibana: лише рев'ювлений q.js і виклики __q з JSON-аргументами ─────
const js = (tabId, text) => ask(chrome('javascript_tool'), { tabId, action: 'javascript_exec', text });
expect('q.js дослівно', js(3, Q_JS), 'pass');
expect('q.js з CRLF і відступами', js(3, '  ' + Q_JS.replace(/\n/g, '\r\n') + '\n'), 'pass');
expect('q.js + дописаний рядок', js(3, Q_JS + '\nfetch("/api/saved_objects/x",{method:"DELETE"})'), 'deny');
expect('q.js зі зміненим рядком', js(3, Q_JS.replace("'/_count'", "'/_delete_by_query'")), 'deny');
expect('__q.errors(JSON)', js(3, 'JSON.stringify(await window.__q.errors({"from":"now-15m"}))'), 'pass');
expect('__q.docs(JSON) без stringify', js(3, 'await __q.docs({"from":"2026-12-08T10:00:00+02:00","size":5})'), 'pass');
expect('__q.count(два аргументи)', js(3, 'await window.__q.count("logstash9-*", {"query":{"match_all":{}}})'), 'pass');
expect('__q з кодом в аргументі', js(3, 'await __q.errors({from: (fetch("/x"), "now-1h")})'), 'deny');
expect('__q з JS-обʼєктом (не JSON)', js(3, "await __q.errors({from:'now-1h'})"), 'deny');
expect('невідомий метод __q', js(3, 'await __q.delete({"id":1})'), 'deny');
expect('ланцюжок після виклику', js(3, 'await __q.errors({"from":"now-1h"}); fetch("/x")'), 'deny');
expect('q.js у Jira не діє', js(7, Q_JS), 'deny');

// ── browser_batch: кожен крок як окремий виклик ───────────────────────────
const batch = (actions) => ask(chrome('browser_batch'), { actions });
expect('пачка: JS у Jira', batch([{ name: 'javascript_tool', input: { tabId: 7, text: '1' } }]), 'deny');
expect('пачка: скрін у Jira', batch([{ name: 'computer', input: { tabId: 7, action: 'screenshot' } }]), 'pass');
expect('пачка: клік у GitLab', batch([{ name: 'computer', input: { tabId: 5, action: 'left_click' } }]), 'ask');
expect('пачка: клік + JS у Jira → найсуворіше', batch([
  { name: 'computer', input: { tabId: 7, action: 'left_click' } },
  { name: 'javascript_tool', input: { tabId: 7, text: '1' } }]), 'deny');
expect('пачка: Jira → стенд, далі JS', batch([
  { name: 'navigate', input: { tabId: 21, url: 'https://jira.entri.com.ua/browse/CMS-1' } },
  { name: 'navigate', input: { tabId: 21, url: 'https://samodzin.foxtrot.cloud/uk/' } },
  { name: 'javascript_tool', input: { tabId: 21, text: '1' } }]), 'pass');
expect('…і перехід запамʼятався', ask(chrome('javascript_tool'), { tabId: 21, text: '1' }), 'pass');
expect('пачка: стенд → Jira, далі JS', batch([
  { name: 'navigate', input: { tabId: 22, url: 'https://samodzin.foxtrot.cloud/uk/' } },
  { name: 'navigate', input: { tabId: 22, url: 'https://jira.entri.com.ua/browse/CMS-1' } },
  { name: 'javascript_tool', input: { tabId: 22, text: '1' } }]), 'deny');
expect('…і перехід запамʼятався', ask(chrome('javascript_tool'), { tabId: 22, text: '1' }), 'deny');
expect('пачка: повна назва mcp__', batch([{ name: 'mcp__claude-in-chrome__file_upload', input: { tabId: 7 } }]), 'deny');

// ── памʼять вкладок: витісняються найстаріші, а не найменші номери ────────
for (let i = 0; i < 45; i++) ask(chrome('navigate'), { url: `https://s${i}.foxtrot.cloud/`, tabId: 900000000 + i });
ask(chrome('navigate'), { url: 'http://foxtrot01-stage-kibana.foxtrot.local/app/discover', tabId: 456 });
for (let i = 45; i < 50; i++) ask(chrome('navigate'), { url: `https://s${i}.foxtrot.cloud/`, tabId: 900000000 + i });
expect('мала вкладка (Stage) не витіснена', ask(chrome('javascript_tool'), { tabId: 456, text: '1' }), 'deny');


// ── navigate без tabId: номер вкладки — лише у відповіді, ловимо в PostToolUse ──
const post = (toolName, toolInput, toolResponse) => execFileSync(process.execPath, [GUARD], {
  input: JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: toolName, tool_input: toolInput, tool_response: toolResponse }),
  encoding: 'utf8', env: { ...process.env, READONLY_GUARD_STATE: STATE } });
post(chrome('navigate'), { url: 'http://foxtrot01-dev-dyn-kibana-g.foxtrot.cloud/app/discover' },
  [{ type: 'text', text: 'Navigated to http://foxtrot01-dev-dyn-kibana-g.foxtrot.cloud/app/discover\n\nTab Context:\n- Executed on tabId: 636047186' }]);
expect('PostToolUse запамʼятав вкладку', js(636047186, '1'), 'deny');
expect('PostToolUse нічого не вирішує', post(chrome('navigate'), { url: 'https://jira.entri.com.ua/' }, 'Executed on tabId: 5').trim(), '');
// ── запис на невідомій вкладці — за останнім переходом ──
ask(chrome('navigate'), { url: 'https://jira.entri.com.ua/browse/CMS-2' });
expect('JS на невідомій після Jira', js(777, '1'), 'deny');
expect('клік на невідомій — як раніше', ask(chrome('computer'), { tabId: 777, action: 'left_click' }), 'pass');
ask(chrome('navigate'), { url: 'https://samodzin.foxtrot.cloud/uk/' });
expect('JS на невідомій після стенда', js(778, '1'), 'pass');

// ── вивід ─────────────────────────────────────────────────────────────────
let failed = 0;
for (const c of cases) {
  const ok = c.actual === c.wanted;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${c.name.padEnd(28)} → ${c.actual}${ok ? '' : ` (очікували ${c.wanted})`}`);
}
console.log(`\n${cases.length - failed}/${cases.length} пройшло`);
process.exit(failed ? 1 : 0);
