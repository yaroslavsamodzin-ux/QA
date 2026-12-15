#!/usr/bin/env node
/**
 * PreToolUse hook: «у зовнішніх системах — тільки читання».
 *
 * CLAUDE.md просить не писати в Jira, GitLab і Kibana. Прохання — не гарантія:
 * воно живе в контексті й може загубитись. Цей хук — примус: він бачить кожен
 * виклик інструмента до того, як той виконався, і вирішує allow / ask / deny.
 *
 * Що вміє і чого не вміє (чесно):
 *   - navigate і tabs_create_mcp несуть url → хост відомий точно;
 *   - computer, form_input, javascript_tool несуть лише tabId → хост беремо
 *     з власного стану (tabId → url), який хук веде сам по викликах navigate;
 *   - якщо вкладку відкрив Ярослав руками, хост невідомий → пропускаємо.
 *     Це свідомий компроміс: блокувати невідоме означало б ламати роботу на стендах.
 *
 * Клік на readonly-хості за замовчуванням не блокується, а питається: розгорнути
 * опис задачі, відкрити вкладку MR, ввести запит у Kibana — це читання, і глухий
 * deny зробив би Jira нечитабельною. Режим міняється в readonly-guard.config.json.
 *
 * Конфіг перечитується на кожен виклик.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const HERE = __dirname;
const CONFIG_PATH = path.join(HERE, 'readonly-guard.config.json');
const STATE_PATH = process.env.READONLY_GUARD_STATE || path.join(HERE, '.state', 'tabs.json'); // тести — свій файл

/** Інструменти, що тільки читають сторінку — крізь них нічого не змінюється. */
const READ_ONLY_TOOLS = new Set([
  'read_page', 'get_page_text', 'find', 'read_console_messages',
  'read_network_requests', 'tabs_context_mcp', 'tabs_close_mcp',
  'list_connected_browsers', 'select_browser', 'switch_browser',
  'resize_window', 'gif_creator', 'shortcuts_list',
]);

/** Інструменти, що взаємодіють зі сторінкою: клік, ввід, гарячі клавіші. */
const INTERACTION_TOOLS = new Set(['computer', 'form_input', 'shortcuts_execute']);

/**
 * Дії `computer`, які нічого не змінюють на боці сервісу: кадр, прокрутка, наведення, пауза.
 * Ярослав 18.09.2026: «не запитуй більше дозволи на скріншоти в кібані».
 * Ярослав 30.09.2026: не питати апрув на кожен скрол.
 * Клік, ввід і гарячі клавіші сюди НЕ входять — клік може влучити в Approve чи
 * Mark as done, Enter відправляє форму. Вони й далі йдуть на підтвердження.
 */
const CAPTURE_ACTIONS = new Set(['screenshot', 'zoom', 'scroll', 'scroll_to', 'hover', 'wait']);

/** Інструменти, у яких на readonly-хості легального застосування немає. */
const WRITE_TOOLS = new Set(['file_upload', 'upload_image', 'javascript_tool']);

// ── дрібні помічники ────────────────────────────────────────────────────────

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function hostOf(url) {
  if (typeof url !== 'string') return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Рішення хука. Порожній вихід = «не втручаюсь», далі вирішують звичайні права. */
function respond(decision, reason) {
  if (decision) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: decision,
        permissionDecisionReason: reason,
      },
    }));
  }
  process.exit(0);
}

// ── стан вкладок ────────────────────────────────────────────────────────────

function loadState() {
  const state = readJson(STATE_PATH, {});
  return (state && typeof state === 'object') ? state : {};
}

// Записи: { "<tabId>": { u: url, t: мс } }. Обрізаємо 40 НАЙСТАРІШИХ за часом: числові ключі обʼєкта JS
// сортує за зростанням, тож «перші ключі» = найменші номери вкладок (Stage-браузер, тести), а не найстаріші.
// Старий формат (рядок-url) читається як найстаріший.
function tabUrl(rec) { return typeof rec === 'string' ? rec : rec && rec.u; }

function rememberTabs(pairs) {
  pairs = pairs.filter(([, url]) => url);
  if (!pairs.length) return;
  const state = loadState();
  let t = Date.now();
  for (const [tabId, url] of pairs) {
    if (tabId !== undefined && tabId !== null) state[String(tabId)] = { u: url, t: t++ };
    state.__last = url;
  }
  const keys = Object.keys(state).filter((k) => k !== '__last');
  if (keys.length > 40) {
    const age = (k) => (typeof state[k] === 'object' && state[k] ? state[k].t || 0 : 0);
    keys.sort((x, y) => age(x) - age(y)).slice(0, keys.length - 40).forEach((k) => delete state[k]);
  }
  try {
    fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
    fs.writeFileSync(STATE_PATH, JSON.stringify(state));
  } catch {
    // Стан — оптимізація, а не вимога. Не змогли записати — просто працюємо далі.
  }
}

/**
 * Який хост зачіпає виклик. Спершу явний url, далі — запамʼятана вкладка.
 * `__last` свідомо НЕ використовуємо для рішення: у паралельних вкладках він бреше.
 */
function resolveHost(toolInput, overlay = {}) {
  const direct = hostOf(toolInput.url);
  if (direct) return { host: direct, certain: true };

  const tabId = toolInput.tabId ?? toolInput.tab_id;
  if (tabId !== undefined && tabId !== null) {
    const known = hostOf(overlay[String(tabId)] || tabUrl(loadState()[String(tabId)]));
    if (known) return { host: known, certain: true };
  }
  return { host: null, certain: false };
}

/** Для запису (JS, вкладення) на невідомій вкладці — останній відомий перехід: гірше, що буде, — зайвий deny на стенді. */
function lastHost(overlay = {}) {
  const o = Object.values(overlay);
  return hostOf(o.length ? o[o.length - 1] : loadState().__last);
}

// ── класифікація хоста ──────────────────────────────────────────────────────

/**
 * readonlyHosts перевіряємо ПЕРШИМИ: Kibana живе на foxtrot.cloud, тобто
 * всередині дозволеного домену стендів, і зворотний порядок її б розблокував.
 */
function classify(host, config) {
  if (!host) return null;
  for (const entry of config.readonlyHosts || []) {
    if (entry.match && host.includes(String(entry.match).toLowerCase())) return entry;
  }
  return null;
}

// ── Bash: записи через CLI та HTTP ──────────────────────────────────────────

/**
 * Шаблони прив'язані до ПОЗИЦІЇ КОМАНДИ: початок рядка або після ; && || | $( ` .
 * Без цього хук блокував би сам себе — `grep "gh pr comment" CLAUDE.md` і будь-яку
 * згадку шаблона в тексті аргумента. Перевірено на собі.
 */
const CMD_START = String.raw`(?:^|[\n;|&]|\$\(|` + '`' + String.raw`)\s*`;

const BASH_WRITE_PATTERNS = [
  { re: new RegExp(CMD_START + String.raw`gh\s+(?:pr|issue|release)\s+(?:comment|review|create|close|edit|merge|delete|ready|reopen|lock|unlock)\b`), what: 'gh — зміна стану PR/issue' },
  { re: new RegExp(CMD_START + String.raw`gh\s+api\b[^|;&]*-X\s*(?:POST|PUT|PATCH|DELETE)\b`, 'i'), what: 'gh api з мутуючим методом' },
  { re: new RegExp(CMD_START + String.raw`glab\s+(?:mr|issue)\s+(?:create|note|approve|merge|close|update)\b`), what: 'glab — зміна стану MR/issue' },
  { re: new RegExp(CMD_START + String.raw`curl\b[^|;&]*\s-X\s*(?:POST|PUT|PATCH|DELETE)\b`, 'i'), what: 'curl з мутуючим методом' },
  { re: new RegExp(CMD_START + String.raw`curl\b[^|;&]*\s(?:--data|--data-raw|--data-binary|--form|-d\s|-F\s)`), what: 'curl з тілом запиту' },
  // PowerShell-еквіваленти curl: Invoke-WebRequest / Invoke-RestMethod та їхні аліаси.
  { re: new RegExp(CMD_START + String.raw`(?:Invoke-WebRequest|Invoke-RestMethod|iwr|irm|wget)\b[^|;&]*-Method\s+(?:POST|PUT|PATCH|DELETE)\b`, 'i'), what: 'PowerShell-запит з мутуючим методом' },
  { re: new RegExp(CMD_START + String.raw`(?:Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b[^|;&]*-(?:Body|InFile|Form)\b`, 'i'), what: 'PowerShell-запит з тілом' },
];

/**
 * Ділить команду на окремі команди за ; & | перенесенням рядка, $( і ` — але не всередині лапок
 * (у URL `?path=...&method=GET` амперсанд — дані). Повертає й «замасковану» копію кожної команди,
 * де роздільники всередині лапок замінені пробілом: шаблони з [^|;&]* тоді не спотикаються об URL.
 */
function splitCommands(command) {
  const out = [];
  let cur = '', masked = '', q = null;
  const push = () => { if (cur.trim()) out.push({ raw: cur.trim(), masked: masked.trim() }); cur = ''; masked = ''; };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (q) {
      if (c === q) q = null;
      else if (c === '\\' && q === '"' && i + 1 < command.length) { cur += c + command[i + 1]; masked += '  '; i++; continue; }
      cur += c; masked += /[;|&\n`]/.test(c) ? ' ' : c;
      continue;
    }
    if (c === '"' || c === "'") { q = c; cur += c; masked += c; continue; }
    if (/[;|&\n`]/.test(c) || (c === '$' && command[i + 1] === '(')) { push(); if (c === '$') i++; continue; }
    cur += c; masked += c;
  }
  push();
  return out;
}

/**
 * Виняток для Kibana: пошук логів через `POST /api/console/proxy?path=<індекс>/_search&method=GET`.
 * Пропускаємо, лише якщо команда — один curl з ОДНИМ буквальним URL (не "$VAR" — його не перевірити),
 * шлях проксі з конфігу, у query лише path і method, а path — читання індексу з білого списку.
 * Ключ Kibana — read-only, тож це другий шар; перший — тут.
 */
function isAllowedKibanaQuery(raw, config) {
  const rule = config.allowedKibanaQueries;
  if (!rule || !rule.endpoint || !rule.reads) return false;
  if (!/^curl\s/.test(raw)) return false;
  // Опції, що підміняють запит або шлють кілька: конфіг з файла, --next, вивантаження файла, форма.
  if (/\s(?:-K|--config|--next|-:|-T|--upload-file|-F|--form|--form-string|--url|--request-target|--connect-to|--resolve)\b/.test(raw)) return false;
  const x = /\s(?:-X|--request)\s*['"]?([A-Za-z]+)/.exec(raw);
  if (x && !/^(?:GET|POST)$/i.test(x[1])) return false;

  const urls = raw.match(/https?:\/\/[^\s"'\\]+/g) || [];
  if (urls.length !== 1) return false;
  let u;
  try { u = new URL(urls[0]); } catch { return false; }
  const kib = classify(u.hostname.toLowerCase(), config);
  if (!kib || kib.label !== 'Kibana') return false;
  if (u.pathname !== rule.endpoint) return false;

  const keys = [...u.searchParams.keys()];
  if (keys.length !== 2 || !keys.includes('path') || !keys.includes('method')) return false;
  const method = u.searchParams.get('method').toUpperCase();
  const p = u.searchParams.get('path');

  // <індекс або шаблон через кому>/<_endpoint>[/<id>][?параметри]; індекс не з "_" — це службові API.
  const m = /^\/?([A-Za-z0-9*][A-Za-z0-9*.,:-]*)\/(_[a-z_]+)(?:\/([A-Za-z0-9_-]+))?(?:\?([A-Za-z0-9_=&.,*%:-]*))?$/.exec(p);
  if (!m) return false;
  const [, , ep, id] = m;
  const allowed = rule.reads[ep];
  if (!allowed || !allowed.includes(method)) return false;
  if ((ep === '_doc') !== Boolean(id)) return false;
  return true;
}

function checkBash(command, config) {
  if (typeof command !== 'string') return null;

  const commands = splitCommands(command);
  const writing = commands.filter((c) => BASH_WRITE_PATTERNS.some((p) => p.re.test(c.masked)));
  const hit = BASH_WRITE_PATTERNS.find((p) => p.re.test(command))
    || (writing.length ? BASH_WRITE_PATTERNS.find((p) => p.re.test(writing[0].masked)) : null);
  if (!hit) return null;

  // Мутуючий запит сам собою не заборонений — заборонений він у бік чужої системи.
  const targets = (config.readonlyHosts || []).filter(
    (e) => e.match && command.toLowerCase().includes(String(e.match).toLowerCase())
  );
  if (targets.length === 0) return null;

  // Пошук логів Kibana — читання, хоч і POST. Пропускаємо, лише якщо КОЖНА мутуюча команда — такий пошук.
  if (writing.length && writing.every((c) => isAllowedKibanaQuery(c.raw, config))) return null;

  const names = targets.map((t) => t.label || t.match).join(', ');
  return `${hit.what} у бік ${names}. CLAUDE.md: у зовнішніх системах — тільки читання. `
       + 'Підготуй текст і віддай Ярославу — публікує він сам.';
}

// ── MCP-сервери зовнішніх систем ────────────────────────────────────────────

/**
 * Конектор до Jira чи GitLab пише напряму: ні браузера, ні шелла в цьому шляху немає.
 * Тому тут свідомо fail-closed: пропускаємо лише те, чиє імʼя явно читає.
 * Повертає причину блокування або null.
 */
function checkMcpTool(fullName, config) {
  const m = /^mcp__([^_]+(?:[^_]|_(?!_))*)__(.+)$/.exec(fullName);
  if (!m) return null;

  const [, server, tool] = m;
  const serverLc = server.toLowerCase();

  const known = (config.mcpExternalServers || []).find((s) => serverLc.includes(String(s).toLowerCase()));
  if (!known) return null;

  const toolLc = tool.toLowerCase();
  const reads = config.mcpReadVerbs || [];
  if (reads.some((v) => toolLc.includes(String(v).toLowerCase()))) return null;

  return `${fullName} — запис у зовнішню систему (${known}). CLAUDE.md: там тільки читання. `
       + 'Якщо ця тулза насправді читає, додай її дієслово в mcpReadVerbs у '
       + '.claude/hooks/readonly-guard.config.json.';
}

// ── головне ─────────────────────────────────────────────────────────────────

function main() {
  let payload;
  try {
    payload = JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    respond(null); // Не зрозуміли вхід — не наша справа блокувати.
  }

  const config = readJson(CONFIG_PATH, null);
  if (!config) respond(null); // Немає конфігу — охорона вимкнена, а не «блокуй усе».

  const fullName = payload.tool_name || '';
  const toolInput = payload.tool_input || {};

  // PostToolUse: navigate / tabs_create без tabId відкривають вкладку самі — її номер є лише у відповіді
  // («Executed on tabId: N»). Без цього така вкладка лишалась невідомою, а невідому PreToolUse пропускає.
  if (payload.hook_event_name === 'PostToolUse') {
    const tool = fullName.replace(/^mcp__claude-in-chrome__/, '');
    if (tool === 'navigate' || tool === 'tabs_create_mcp') {
      const resp = typeof payload.tool_response === 'string' ? payload.tool_response : JSON.stringify(payload.tool_response || '');
      const m = /Executed on tabId:\s*(\d+)/.exec(resp) || /"tabId"\s*:\s*(\d+)/.exec(resp);
      const id = toolInput.tabId ?? toolInput.tab_id ?? (m && m[1]);
      if (id !== undefined && id !== null && hostOf(toolInput.url)) rememberTabs([[id, toolInput.url]]);
    }
    process.exit(0);
  }

  // PowerShell — окремий інструмент із тим самим полем `command`. На Windows він
  // основний, тому матчити лише Bash означало б лишити двері відчиненими.
  if (fullName === 'Bash' || fullName === 'PowerShell') {
    const reason = checkBash(toolInput.command, config);
    respond(reason ? 'deny' : null, reason);
  }

  if (!fullName.startsWith('mcp__claude-in-chrome__')) {
    const reason = checkMcpTool(fullName, config);
    respond(reason ? 'deny' : null, reason);
  }
  const tool = fullName.slice('mcp__claude-in-chrome__'.length);

  // Пачка дій: кожен крок — як окремий виклик, переходи всередині пачки враховуються для наступних кроків
  // і запамʼятовуються. Рішення — найсуворіше: deny > ask > пропустити. Раніше пачка проходила без перевірки.
  if (tool === 'browser_batch') {
    const overlay = {};
    const navs = [];
    let worst = null;
    for (const [i, item] of (toolInput.actions || []).entries()) {
      const name = String((item && item.name) || '').replace(/^mcp__claude-in-chrome__/, '');
      const input = (item && item.input) || {};
      if (name === 'navigate' || name === 'tabs_create_mcp') {
        const tabId = input.tabId ?? input.tab_id;
        if (tabId !== undefined && tabId !== null && hostOf(input.url)) overlay[String(tabId)] = input.url;
        navs.push([tabId, input.url]);
        continue;
      }
      const d = decideChrome(name, input, config, overlay);
      if (d && (!worst || RANK[d.decision] > RANK[worst.decision])) worst = { ...d, reason: `крок ${i + 1} (${name}): ${d.reason}` };
    }
    rememberTabs(navs);
    respond(worst && worst.decision, worst && worst.reason);
  }

  if (tool === 'navigate' || tool === 'tabs_create_mcp') {
    rememberTabs([[toolInput.tabId ?? toolInput.tab_id, toolInput.url]]);
    respond(null);
  }

  const d = decideChrome(tool, toolInput, config, {});
  respond(d && d.decision, d && d.reason);
}

const RANK = { ask: 1, deny: 2 };

// ── дозволений скрипт у Kibana ──────────────────────────────────────────────
// Довільний JS на readonly-хостах заборонений. Виняток — дослівно файл з allowedScripts (його рев'ювлено: він
// лише читає) і виклик його обʼєкта, де аргументи — чистий JSON, тобто дані, а не код.

const norm = (t) => String(t || '').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();

function allowedScript(text, label, config) {
  for (const a of config.allowedScripts || []) {
    if (a.label !== label) continue;
    let file;
    try { file = fs.readFileSync(path.join(HERE, '..', '..', a.file), 'utf8'); } catch { continue; }
    if (norm(text) === norm(file)) return `дослівно ${a.file}`;
    // Розгортаємо обгортки явно: [await] [JSON.stringify(] [await] [window.]G.метод(<JSON>) [)] [;]
    let t = norm(text).replace(/;\s*$/, '').replace(/^await\s+/, '');
    const sm = /^JSON\.stringify\(([\s\S]*)\)$/.exec(t);
    if (sm) t = sm[1].trim().replace(/^await\s+/, '');
    const m = new RegExp('^(?:window\\.)?' + a.global + '\\.(' + (a.methods || []).join('|') + ')\\(([\\s\\S]*)\\)$').exec(t);
    if (!m) continue;
    try { JSON.parse('[' + m[2] + ']'); } catch { continue; } // аргументи — лише JSON: рядок, число, обʼєкт, масив
    return `${a.global}.${m[1]}(JSON)`;
  }
  return null;
}

function decideChrome(tool, toolInput, config, overlay) {
  if (READ_ONLY_TOOLS.has(tool)) return null;

  let { host } = resolveHost(toolInput, overlay);
  if (!host && WRITE_TOOLS.has(tool)) host = lastHost(overlay);
  const entry = classify(host, config);
  if (!entry || entry.mode === 'off') return null;

  const label = entry.label || entry.match;

  if (WRITE_TOOLS.has(tool)) {
    if (tool === 'javascript_tool' && allowedScript(toolInput.text ?? toolInput.code, label, config)) return null;
    const mode = config.uploadsAndScripts === 'ask' ? 'ask' : 'deny';
    return { decision: mode, reason:
      `${tool} на ${label} (${host}) — це запис у зовнішню систему. `
      + 'Читати сторінку треба через read_page / get_page_text. '
      + (label === 'Kibana' ? 'Логи — лише qa-toolkit/kibana/q.js дослівно і виклики window.__q.*(<JSON>). ' : '')
      + 'CLAUDE.md: у Jira, GitLab і Kibana — тільки читання.' };
  }

  if (INTERACTION_TOOLS.has(tool)) {
    // Скріншот і zoom — читання: пропускаємо без підтвердження на будь-якому хості.
    if (tool === 'computer' && CAPTURE_ACTIONS.has(toolInput.action)) return null;
    if (entry.mode === 'deny') {
      return { decision: 'deny', reason:
        `Взаємодія зі сторінкою ${label} (${host}) заблокована режимом "deny". `
        + 'Читай через read_page / get_page_text; змінити режим — '
        + '.claude/hooks/readonly-guard.config.json.' };
    }
    return { decision: 'ask', reason:
      `${label} (${host}) — система «тільки читання». Дія ${tool} допустима, `
      + 'лише якщо це читання: розгорнути опис, відкрити вкладку, ввести запит у Kibana. '
      + 'Якщо це коментар, статус, лейбл, апрув чи збереження — відмов.' };
  }

  return null;
}

main();
