// /qa-watch: повільні запити й дублі на одну дію — у вкладці стенда, через javascript_tool.
//
// Встановлення (раз на сторінку; після переходу — знову, drain() скаже 'NOINSTALL'):
//   вставити ВЕСЬ цей файл у javascript_tool. Повертає 'installed' або 'already'.
// Тік:
//   window.__qaNet ? JSON.stringify(window.__qaNet.drain()) : 'NOINSTALL'
//
// drain() → {p: шлях сторінки, n: XHR/fetch з минулого тіка, a: дій, slow: [...], dup: [...], fail: [...]}
//   slow — запит довший за SLOW_MS: {m, u, ms, st}
//   dup  — той самий метод+URL+тіло ≥2 разів в одній дії й ближче DUP_MS між собою: {m, u, x, act}
//   fail — статус ≥ 400 або мережевий збій: {m, u, st}
// Шум (аналітика, теги, webevent, SSE/polling) відкинуто. Без тіла й заголовків у виводі — лише шлях і короткий
// хеш тіла, щоб не тягнути телефони/токени в чат.
(() => {
  if (window.__qaNet) return 'already';
  const SLOW_MS = window.__qaNetSlowMs || 1500, DUP_MS = 2000; // поріг можна задати до встановлення: window.__qaNetSlowMs = 3000
  const NOISE = /google|gtm|doubleclick|facebook|tiktok|hotjar|clarity|\/tags\/v\d|site-events|webevent|site-script\/v1\/event|\/collect|sentry|newrelic|\.(png|jpe?g|webp|svg|gif|woff2?|ttf|css|js)(\?|$)/i;
  const short = u => { try { const x = new URL(u, location.href); return (x.host === location.host ? '' : x.host) + x.pathname + (x.search ? '?…' : ''); } catch { return String(u).slice(0, 80); } };
  const hash = s => { if (s == null) return ''; s = typeof s === 'string' ? s : (s instanceof URLSearchParams ? s.toString() : (s instanceof FormData ? [...s.keys()].join('&') : '[body]')); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

  const st = { reqs: [], acts: [{ t: performance.now(), l: 'load' }], seen: new Set() };
  const act = () => st.acts[st.acts.length - 1];
  const label = e => { const el = e.target && e.target.closest && e.target.closest('button,a,[role=button],input,select,label,[data-add-to-cart]'); const t = el ? (el.getAttribute('aria-label') || el.textContent || el.name || el.id || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 30) : ''; return `${e.type}${t ? ' «' + t + '»' : ''}`; };
  ['click', 'submit', 'change'].forEach(ev => addEventListener(ev, e => st.acts.push({ t: performance.now(), l: label(e) }), true));
  addEventListener('keydown', e => { if (e.key === 'Enter') st.acts.push({ t: performance.now(), l: label(e) }); }, true);

  const add = r => { if (!NOISE.test(r.url)) { r.act = act().l; st.reqs.push(r); } };
  // fetch / XHR: метод, тіло, статус
  const of = window.fetch;
  window.fetch = function (input, init = {}) {
    const url = typeof input === 'string' ? input : input.url, m = (init.method || (input && input.method) || 'GET').toUpperCase();
    const r = { m, url, b: hash(init.body), t0: performance.now(), src: 'w' }; add(r);
    return of.apply(this, arguments).then(res => { r.st = res.status; r.ms = performance.now() - r.t0; return res; }, err => { r.st = 'ERR'; r.ms = performance.now() - r.t0; throw err; });
  };
  const oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, url) { this.__qa = { m: String(m).toUpperCase(), url: String(url), src: 'w' }; return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (body) {
    const r = this.__qa; if (r) { r.b = hash(body); r.t0 = performance.now(); add(r); this.addEventListener('loadend', () => { r.st = this.status || 'ERR'; r.ms = performance.now() - r.t0; }); }
    return os.apply(this, arguments);
  };
  // Resource Timing: запити до встановлення (buffered) і ті, що пройшли повз обгортку
  new PerformanceObserver(list => list.getEntries().forEach(e => {
    if (!['fetch', 'xmlhttprequest', 'beacon'].includes(e.initiatorType)) return;
    if (st.reqs.some(r => r.src === 'w' && r.url && new URL(r.url, location.href).href === e.name && Math.abs(r.t0 - e.startTime) < 50)) return;
    const a = [...st.acts].reverse().find(x => x.t <= e.startTime) || st.acts[0];
    if (!NOISE.test(e.name)) st.reqs.push({ m: '?', url: e.name, b: '', t0: e.startTime, ms: e.duration, st: e.responseStatus || undefined, act: a.l, src: 'rt' });
  })).observe({ type: 'resource', buffered: true });

  window.__qaNet = {
    drain() {
      const done = st.reqs.filter(r => r.ms != null && !r.drained);
      done.forEach(r => (r.drained = true));
      const slow = done.filter(r => r.ms > SLOW_MS).map(r => ({ m: r.m, u: short(r.url), ms: Math.round(r.ms), st: r.st }));
      const fail = done.filter(r => r.st === 'ERR' || r.st >= 400).map(r => ({ m: r.m, u: short(r.url), st: r.st }));
      const groups = {};
      done.forEach(r => { const k = `${r.act}|${r.m}|${new URL(r.url, location.href).href}|${r.b}`; (groups[k] = groups[k] || []).push(r); });
      const dup = Object.values(groups).filter(g => g.length > 1 && g.some((r, i) => i && r.t0 - g[i - 1].t0 < DUP_MS))
        .map(g => ({ m: g[0].m, u: short(g[0].url), x: g.length, act: g[0].act }));
      const acts = st.acts.length; st.acts = [act()];
      st.reqs = st.reqs.filter(r => !r.drained);
      return { p: location.pathname, n: done.length, a: acts - 1, slow: slow.slice(0, 6), dup: dup.slice(0, 6), fail: fail.slice(0, 6) };
    },
  };
  return 'installed';
})();
