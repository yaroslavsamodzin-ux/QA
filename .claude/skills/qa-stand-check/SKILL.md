---
name: qa-stand-check
description: Перевірити, чи готовий динамічний стенд до тестування задачі — збірка в Jenkins (впала / йде / що задеплоєно), той самий коміт, що в MR, мітки Db_changed / Conf_changed / NuGet_changed, накатаний SQL, живі стенд, БД і Kibana. Використовуй сам перед першим кейсом будь-якого прогону чи ретесту на <user>.foxtrot.cloud, а також на "перевір стенд", "чи задеплоїлось", "що на стенді", "можна тестувати?", "чому не працює на стенді".
---

# Перевірка стенда перед тестуванням

Мета — не завести хибний баг на протухлому, недозібраному чи неналаштованому стенді.
Запускай **до першого кейсу** прогону й **до кожного ретесту**. Повний опис — `qa-toolkit/stand-check/README.md`.

## 0. Браузер

`list_connected_browsers` → `inUse` має бути **Work Chrome** (deviceId — у пам'яті
`reference_chrome_browser_device_ids`). Ні — `select_browser` з його id. Stage і Personal для цього не годяться:
у Personal Jenkins просить логін, а стенд «не відкривається» — це не стан стенда.

## 1. Зібрати факти → `qa-toolkit/tasks/<KEY>/stand-check/facts.json`

1. **MR задачі.** Ключі задач розробника — з Test-задачі в Jira (зв'язки / «Testing by»). Для кожного:
   `navigate` на `https://git.foxtrot.ua/api/v4/groups/121/merge_requests?state=opened&search=<ключ>&in=title`,
   `get_page_text`. Перевір, чи немає MR того ж ключа в інших репо — одна задача часто має site + api-* + common.
2. **Коміти кожного MR:** `…/api/v4/projects/<project_id>/merge_requests/<iid>/commits?per_page=6`.
3. **Jenkins:** окремим `navigate` на `https://deploy.foxtrot.ua/job/dev/job/deploy-dyn-env-paralell/`, потім
   `node qa-toolkit/stand-check/snippet.js <стенд> <репо>...` і його вивід — у `javascript_tool`. Результат —
   у `facts.jenkins` як є.
4. **Стенд** — окремим `navigate` на `https://<стенд>.foxtrot.cloud/uk`; **dyn Kibana** — `http://` (не https).
5. `lastTestedRevs` — лише якщо в `run.json` ще немає `runs[].revs`.

Формат і приклад — `qa-toolkit/tasks/CMS-28449/stand-check/facts.json`.

## 2. Запустити

```bash
node qa-toolkit/stand-check/check.js <KEY>
```

## 3. Діяти за вердиктом

- **✗ СТОП** — не тестувати. Скажи Ярославу коротко, що саме (збірка впала з такою помилкою / на стенді не той
  коміт / SQL не накатано) і що потрібно від нього. SQL накатувати лише з його дозволу на цей накат.
- **⚠** — можна, але застереження йдуть у «Середовище» звіту (`runs[].env` у `run.json`).
- **✓** — номер збірки й коміти — у `runs[].env` і `runs[].revs` поточного прогону.
- «Іде збірка» — не чекати мовчки: `Monitor` на Jenkins не вийде (shell → 403), тож скажи Ярославу й перевір ще раз
  через кілька хвилин.

Незалежно від вердикту: Jenkins, GitLab, Jira — тільки читання. Нічого не перезапускати й не мітити.
