# stand-check — чи готовий стенд до тестування задачі

Ловить хибні баги до першого кейсу: збірка впала або ще йде, на стенді не той коміт, гілка не та,
SQL з `Db_changed` не накатано, `Conf_changed` / `NuGet_changed` без ребілду, стенд чи БД лежать.

```bash
node qa-toolkit/stand-check/check.js CMS-28449   # → tasks/CMS-28449/stand-check/stand-check.md
```

Вихід: **0** — стенд готовий, **1** — можна, але з застереженнями, **2** — стоп.

## Звідки дані

Jenkins і dyn-стенд з shell недоступні (403 / DNS), JS у GitLab блокує readonly-hook, тому факти
збираються в **Work Chrome** і складаються у `tasks/<KEY>/stand-check/facts.json`. БД і накатаний SQL
`check.js` перевіряє сам.

| Що | Як | Куди в facts.json |
|---|---|---|
| MR задачі (усі репо) | `navigate` → `https://git.foxtrot.ua/api/v4/groups/121/merge_requests?state=opened&search=<ключ розробника>&in=title` → `get_page_text`. Шукати за ключем **задачі розробника** (CMS-28738), не Test-задачі | `mrs[]`: `ref`, `repo`, `state`, `branch` (source_branch), `sha`, `labels` |
| Останні коміти MR | `…/api/v4/projects/<project_id>/merge_requests/<iid>/commits?per_page=6` | `mrs[].commits[]`: `sha` (10 символів), `title`, `date` |
| Jenkins | вкладка `https://deploy.foxtrot.ua/job/dev/job/deploy-dyn-env-paralell/`, потім `javascript_tool` з виводом `node qa-toolkit/stand-check/snippet.js <стенд> <репо>...` | `jenkins` — JSON як є |
| Стенд | окремим `navigate` на `https://<стенд>.foxtrot.cloud/uk` | `standStatus`: `reachable`, `note` |
| dyn Kibana | `http://foxtrot01-dev-dyn-kibana-g.foxtrot.cloud/app/home` (тільки http) | `kibana.reachable` |
| Ключі розробника | з задачі | `devKeys[]` — для пошуку в `sql/applied.md` |

Мітки — **з API, не з сайдбару MR**: сайдбар довантажує їх пізніше й дає хибне «Labels None».

`lastTestedRevs` (`{ "foxtrot-site": "4767042257" }`) — що було на стенді при останньому прогоні.
Якщо не задано, береться з `runs[-1].revs` у `run.json` (run-report) — записуй туди `revs` кожного прогону.

## Що перевіряє

1. Стенд відповідає; якщо ні — чи жива dyn Kibana (усе вимкнено ввечері / стенд перевикладається).
2. БД `foxtrot_dev` (`pg.py -t dev "select now()"`).
3. Jenkins: остання збірка стенда — BUILDING (чекати), FAILURE (на стенді старий код, помилки компіляції),
   SUCCESS (що й коли задеплоєно). Job тримає лише ~20 останніх збірок усіх стендів: якщо успішної
   збірки в історії вже немає, «що на стенді» береться з останнього прогону.
4. Кожен MR: гілка в параметрах збірки = source_branch; `DEPLOY_*` сервісу не false; коміт на стенді =
   головний коміт MR. Якщо ні — новіші коміти **лише злиття master** (⚠, код задачі той самий) чи
   **коміти задачі** (✗, ретест того, що вони зачіпають).
5. Мітки: `Db_changed` → запис у `tasks/<KEY>/sql/applied.md`; `Conf_changed` → уточнити конфіг;
   `NuGet_changed` → усі сервіси перевикладено; `Need_Fix` / `Code_Review_Failed`; немає `On_Testing`.
6. Відносно останнього прогону: лише злиття master → достатньо smoke; нові коміти задачі → ретест.

## Межі

- Macaron розробники заливають на `<user>.macaron.foxtrot.cloud` без MR і без Jenkins — для таких задач
  версію підтверджує лише поведінка стенда.
- Прапорці фіч (`CustomSettings` в `appsettings.json`) не звіряються: у master там бойові секрети, а
  значення на стенді звідси не видно. Перед багом «фіча відсутня» — дивитись прапорець руками.
