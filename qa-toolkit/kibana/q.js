(() => {
  // __q — лише читання логів Kibana. Hook пускає javascript_tool у Kibana, тільки якщо текст дослівно = цей файл,
  // а виклики — `window.__q.<метод>(<лише JSON>)`. Змінив файл — тести hook і SKILL qa-watch теж.
  if (window.__q) return 'already';
  const IDX = /^(?![_.])[A-Za-z0-9_.*,-]{1,120}$/;
  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  const es = async (index, suffix, body) => {
    if (!IDX.test(index)) throw new Error('index: лише імена/маски індексів');
    if (body !== undefined && !isObj(body)) throw new Error('body: лише обʼєкт');
    const r = await fetch('/api/console/proxy?path=' + encodeURIComponent(index + suffix) + '&method=GET', {
      method: 'POST',
      headers: { 'kbn-xsrf': 'true', 'x-elastic-internal-origin': 'Kibana', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error('ES ' + r.status + ': ' + JSON.stringify(j.error || j).slice(0, 300));
    return j;
  };
  const levelError = { bool: { should: [{ term: { level: 'Error' } }, { term: { 'level.keyword': 'Error' } }], minimum_should_match: 1 } };
  const where = (o) => {
    const f = [levelError, { range: { '@timestamp': { gte: o.from, lte: o.to || 'now' } } }];
    (o.filter || []).forEach((x) => isObj(x) && f.push(x));
    return { bool: { filter: f } };
  };
  const buckets = (a) => (a ? a.buckets.map((b) => [b.key, b.doc_count]) : []);
  window.__q = {
    // Помилки (level Error) за вікно, згруповано. o: {from, to?, index?, filter?: [ES-фільтри]}
    async errors(o) {
      const j = await es(o.index || 'logstash9-*,logstash-*', '/_search', {
        size: 0, track_total_hits: true, query: where(o),
        aggs: {
          tpl: { terms: { field: 'messageTemplate.keyword', size: 12 } },
          path: { terms: { field: 'fields.RequestPath.keyword', size: 8 } },
          lt: { terms: { field: 'fields.LogType.keyword', size: 6 } },
        },
      });
      return { total: j.hits.total.value, tpl: buckets(j.aggregations.tpl), path: buckets(j.aggregations.path), lt: buckets(j.aggregations.lt) };
    },
    // Документи помилок з _id і _index — для звіту. o: як у errors + size (≤ 20)
    async docs(o) {
      const j = await es(o.index || 'logstash9-*,logstash-*', '/_search', {
        size: Math.min(o.size || 10, 20), query: where(o), sort: [{ '@timestamp': 'desc' }],
        _source: ['@timestamp', 'messageTemplate', 'message', 'fields.RequestPath', 'fields.LogType'],
      });
      return j.hits.hits.map((h) => ({
        _id: h._id, _index: h._index, t: h._source['@timestamp'],
        path: h._source.fields && h._source.fields.RequestPath,
        msg: String(h._source.messageTemplate || h._source.message || '').slice(0, 140),
      }));
    },
    // Довільний пошук / підрахунок / мапінг поля — теж лише читання (_search, _count, _mapping).
    search: (index, body) => es(index, '/_search', body),
    count: (index, body) => es(index, '/_count', body).then((j) => j.count),
    mapping: (index, field) => {
      if (!/^[A-Za-z0-9_.@-]{1,80}$/.test(field)) throw new Error('field');
      return es(index, '/_mapping/field/' + field);
    },
  };
  return 'installed';
})();
