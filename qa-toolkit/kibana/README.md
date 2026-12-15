# Kibana

## `q.js` — логи прямо у вкладці Kibana (основний шлях)

Єдиний скрипт, який hook пускає в Kibana: вставити вміст `q.js` дослівно в `javascript_tool`, далі виклики
`JSON.stringify(await window.__q.errors({"from":"now-1h"}))` / `__q.docs({...})` з аргументами-JSON. Лише читання
(`_search`, `_count`, `_mapping` через console proxy). Свій dyn-стенд — фільтр `fields.LogType.keyword` =
`site-foxtrot-<user>`. Подробиці й приклади — skill `qa-watch`, розділ «Як дивитись Kibana дешево».

**Вкладка Kibana — одна і своя (стосується й `discover.js`):**
- **Перед відкриттям** — `tabs_context_mcp`. Вкладка stage- чи dyn-Kibana вже є в групі — працювати в ній
  (`q.js` встановити знову, якщо `__q` зник), нову не створювати.
- **Після читання логів** — закрити її `tabs_close_mcp` одразу, ще до звіту. Виняток — поки йде `/qa-watch`:
  тоді вкладку закриває зупинка циклу. Вкладки з минулих сесій (після `/clear`) у групі не видно — їх прибирає
  Ярослав; тому закривати свою треба в тій самій сесії, інакше вона висітиме.

## `discover.js` — запасний шлях без скриптів


Kibana Error перед кожним звітом — обов'язковий крок. Скрипт прибирає ручну частину: збирає URL
Discover з правильним часом і колонками, а текст сторінки розбирає в таблицю доказів.

## Чому так, а не через API

- `javascript_tool` у Kibana блокує readonly-hook (`uploadsAndScripts: deny`).
- Пошуковий API Kibana (`/internal/search`, `/api/console/proxy`) — лише POST, а POST у бік Kibana
  hook теж блокує. Hook — страховка Ярослава; змінювати його може лише він.
- Elasticsearch dyn-кластера напряму (GET `_search?q=…` з shell) був би найкращим варіантом, але адреса
  невідома: на хості Kibana порту 9200 немає, у видимих репо GitLab її теж немає. Знайдеться адреса —
  додати команду `es` сюди.

## Як

```bash
# 1. URL: час — київський, як на годиннику (або ISO з Z)
node qa-toolkit/kibana/discover.js url --stand samodzin --from "2026-12-08 10:00" [--to "…"] [--kql "…"] [--env dyn|stage|prod]
```

2. У **Work Chrome**: `navigate` на надрукований HOME, **окремим** `navigate` на URL (інакше Discover
   віддає попередній результат), зачекати ~10 с, `get_page_text`. Немає «Documents (N)» і немає
   «No results» — сторінка ще вантажиться, зняти ще раз.
3. Текст сторінки — у файл `tasks/<KEY>/evidence/kibana-<дата>.txt`, далі:

```bash
node qa-toolkit/kibana/discover.js parse qa-toolkit/tasks/<KEY>/evidence/kibana-<дата>.txt \
     --out qa-toolkit/tasks/<KEY>/evidence/kibana-errors.md
```

Результат: `kibana-errors.md` (групи з кількістю, першим/останнім часом, прикладом `_id`/`_index`,
шляхом; повний список документів) і `kibana-errors.json` — групи без фону, готові для `logs`
у `run.json` чи `defects[].logs`.

## Що варто знати

- **Час.** Discover малює час у поясі браузера (Europe/Warsaw), на годину раніше за київський; скрипт
  переводить у київський. Доказ — `_id` + `_index`, не час.
- **Ліміт 100 рядків** на сторінку. Якщо «Documents (N)» більше, ніж розібрано, — скрипт попереджає:
  звузити період.
- **Нуль — не доказ.** «Немає помилок» перевіряти позитивним контролем: той самий період без фільтра стенда.
- **Фон** (`NOISE` у скрипті): стікери, відсутні в `foxtrot_dev`, і обриви запиту клієнтом. У звіті —
  одним рядком з кількістю. Решта груп — «розібрати: від MR?»: відкрити стек через
  `<kibana>/app/discover#/doc/<dataViewId>/<_index>?id=<_id>`.
- **Свій стенд у спільній dyn Kibana** — фільтр `fields.LogType:*<стенд>*` (site-foxtrot-<стенд>,
  api-main-<стенд>…). Під час деплою чужі стенди теж пишуть — не приписувати собі.
- Prod (`logs.foxtrot.ua`): шлях шукати словом, не шаблоном (`fields.RequestPath:shops`), текст —
  `message:*Слово*`; передавай через `--kql`.
