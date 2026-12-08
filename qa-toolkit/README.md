# qa-toolkit

Набір інструментів під щоденне ручне тестування. Кожен пункт має слеш-команду —
Claude сам знає, коли її брати, але можна викликати й напряму.

| Команда | Що робить |
|---|---|
| `/qa-android` | тестування на реальному Android-телефоні |
| `/qa-watch` | стежить за консоллю й мережею, поки ти тестуєш руками |
| `/qa-bug` | збирає готовий баг-репорт під Jira |
| `/qa-checklist` | чекліст із задачі Jira як інтерактивна сторінка |
| `/qa-run` | прогнати чекліст і скласти звіт про тестування |
| `/qa-responsive` | верстка на всіх розширеннях + візуальна регресія |
| `/qa-testdata` | граничні дані й автопрогін форм |
| `/qa-trace` | звʼязує UI з логами Kibana та відповідями API |
| `/qa-browsershot` | скріншот вікна браузера разом з його UI — видно, який це браузер |
| `/qa-stand-check` | чи готовий стенд: збірка Jenkins, коміт MR на стенді, мітки, SQL, БД, Kibana |
| `smoke/smoke.js`, `smoke/ui.js` | smoke стейджу після релізу: 9 HTTP-перевірок + 4 шляхи покупця до чекауту (без оформлення) |
| `watch/netwatch.js` | для `/qa-watch`: повільні запити > 1,5 с, дублі на одну дію, 4xx/5xx — сніпет у вкладку стенда |
| `testdata/find.py` | каталог тестових даних з БД стенда: подарунок, «Разом дешевше», передзамовлення, комплект, немає в наявності, акції… з URL |
| `kibana/discover.js` | Kibana Error за період: URL Discover з київським часом → таблиця з `_id`/`_index`, групи, фон |
| `run-report/build.js` | звіт і коментар Jira з одного `tasks/<KEY>/run.json`; перепрогін — оновив і перегенерував |

---

## Швидкий старт

### Верстка на всіх ширинах

```bash
node qa-toolkit/responsive/responsive.js https://стенд/сторінка
```

Дає `report.md` зі списком проблем і скріншоти кожної ширини.
Ширини налаштовуються у `responsive/viewports.json`.

### Візуальна регресія

```bash
set QA_URLS=https://стенд/a,https://стенд/b
npx playwright test --config qa-toolkit/visual/playwright.config.js --update-snapshots  # еталон
npx playwright test --config qa-toolkit/visual/playwright.config.js                      # після деплою
npx playwright show-report qa-toolkit/visual/report
```

### Прогін поля через граничні значення

```bash
node qa-toolkit/testdata/autofill.js --list
node qa-toolkit/testdata/autofill.js https://стенд/reg --field "#email" --set email --submit "button[type=submit]"
```

### Скріншот вікна браузера з його інтерфейсом

```powershell
powershell -ExecutionPolicy Bypass -File qa-toolkit\screenshots\window-capture.ps1 list
powershell -ExecutionPolicy Bypass -File qa-toolkit\screenshots\window-capture.ps1 shot chrome -Task CMS-1234
powershell -ExecutionPolicy Bypass -File qa-toolkit\screenshots\window-capture.ps1 all -Task CMS-1234
```

Знімає вікно цілком — вкладки, адресний рядок, рамку, — тому в доказі видно, що це
саме Chrome, Opera, Firefox чи Edge. Захват іде через `user32!PrintWindow`, вікно
не мусить бути на передньому плані. `all` додає `browsers.json` з версіями.
Розширення браузера для цього не потрібне; сторінку в потрібному браузері
відкриває Ярослав.

### Android

```powershell
powershell -ExecutionPolicy Bypass -File qa-toolkit\android\setup.ps1   # один раз
powershell -ExecutionPolicy Bypass -File qa-toolkit\android\adb.ps1 devices
powershell -ExecutionPolicy Bypass -File qa-toolkit\android\adb.ps1 open https://стенд
powershell -ExecutionPolicy Bypass -File qa-toolkit\android\adb.ps1 audit
```

---

## Структура

```
qa-toolkit/
  responsive/
    responsive.js      аудит верстки на N ширинах
    viewports.json     набори розширень
  visual/
    visual.spec.js     візуальна регресія
    playwright.config.js
    baseline/          еталонні скріншоти (комітяться)
  testdata/
    payloads.json      граничні значення з очікуваною реакцією
    autofill.js        автопрогін поля через набір
    find.py            каталог тестових даних з БД (finders/*.sql)
  android/
    setup.ps1          встановлення adb
    adb.ps1            команди під тестування
  screenshots/
    window-capture.ps1 знімок вікна браузера разом з його UI
  stand-check/
    check.js           facts.json → вердикт готовності стенда
    jenkins-snippet.js збір даних Jenkins у браузері (snippet.js друкує готовий)
  kibana/
    discover.js        url → Discover; parse → kibana-errors.md/.json
  run-report/
    build.js           run.json → report.html, report.md, jira-comment*.txt
    example/run.json   приклад з двома прогонами
  tasks/<KEY>/         незавершена задача: скріншоти, GIF, JSON логів, звіт
  tasks/_done/<KEY>/   завершені задачі й разові дослідження
  tasks/_watch/        робоча папка /qa-watch
```

Згенеровані папки (`report/`, `tasks/`, `test-results/`) у git не потрапляють —
див. `qa-toolkit/.gitignore`.

---

## Вимоги

- **Node + Playwright** — уже в репо (`@playwright/test` 1.57.0). Браузери:
  `npx playwright install chromium`, якщо скрипт скаржиться на відсутній executable.
- **adb** — ставиться скриптом `android/setup.ps1` у `%LOCALAPPDATA%\platform-tools`,
  без прав адміністратора і без root на телефоні.
- **Postman CLI** (`postman`, 1.31) — запускає YAML-колекцію `PostmanCollection/postman/collections/Фокстрот/`, спільну з
  застосунком Postman; **newman** — для JSON-колекцій (`PostmanTests/`, задачних). Див. `PostmanCollection/README.md`.
- **VPN** — обовʼязковий для Kibana.

## Особливості середовища

Скрипти `.ps1` мають бути збережені **у UTF-8 з BOM** — Windows PowerShell 5.1
інакше читає кирилицю як ANSI і падає на парсингу. Якщо редагуєш їх і зʼявились
`ParserError` з абракадаброю — причина саме в цьому:

```powershell
$p = "qa-toolkit\android\adb.ps1"
$c = Get-Content -Raw -Encoding UTF8 $p
[System.IO.File]::WriteAllText($p, $c, (New-Object System.Text.UTF8Encoding $true))
```
