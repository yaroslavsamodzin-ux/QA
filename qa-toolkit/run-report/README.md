# run-report — звіт і коментар Jira з одного джерела

Усі результати задачі живуть у `qa-toolkit/tasks/<KEY>/run.json`. Звіт і коментар —
**похідні**, руками не редагуються: змінив `run.json` → перегенерував.

```bash
node qa-toolkit/run-report/build.js CMS-28449              # report.html, report.md, jira-comment.txt
node qa-toolkit/run-report/build.js CMS-28449 --dev yurii  # + jira-comment-yurii.txt (його дефекти й кейси)
node qa-toolkit/run-report/build.js CMS-28449 --check      # лише перевірка, нічого не пише
```

Шукає папку в `tasks/` і `tasks/_done/`; можна дати й шлях. Повний приклад — `example/run.json`.

## Перепрогін

1. Дописати в `runs[]` новий прогін (`id`, `short`, `label`, `env`, `summary`, `verdict`).
2. У кожен перепрогнаний кейс — новий запис у `results[]` з `run` нового прогону.
   Старі записи **не правити** — з них береться історія «30.11 Failed → 07.12 Passed».
3. Дефект, що пройшов ретест: `status: "fixed"`, `fixedIn: <id прогону>`, `fixedText` — рядок для «Виправлено».
4. Оновити `jira.summary` і перегенерувати.

Кейси, яких у новому прогоні не торкались, лишаються з останнім статусом і позначкою
«з прогону 30.11» — видно, що саме не перепроганялось. Копій `retest-*.md` не робити.

## Поля

| Де | Поле | Що |
|---|---|---|
| корінь | `key`, `title`, `links` | шапка звіту |
| `runs[]` | `id`, `short`, `label`, `time`, `env[]`, `summary`, `verdict` | прогони за порядком; останній = поточний стан |
| `groups[]` | `id`, `title` | розділи коментаря Jira (Залогінений / Гість / Мобільна ширина…), у цьому порядку |
| `cases[]` | `id`, `group`, `title`, `expected`, `jira`, `dev` | `jira` — рядок «дія -> результат» для коментаря; `false` — не включати (Kibana, стенд) |
| `cases[].results[]` | `run`, `status`, `evidence[]`, `note`, `defect` | `status`: Passed / Failed / Partial / Blocked / Skipped |
| `defects[]` | `id`, `severity`, `status`, `type`, `dev`, `cases[]`, `title`, `steps`, `actual`, `expected`, `origin`, `evidence[]` | `status`: open / fixed / withdrawn; `type`: error / subtask; `origin` — напр. «ЗЛАМАВ MR, на проді працює правильно» |
| | `fixedIn`, `fixedText`, `withdrawnReason` | для виправлених і знятих |
| корінь | `sections[]` (`title`, `md`), `questions`, `logs`, `risks` | вільний текст; підтримує `- списки`, `` `код` ``, `**жирне**`, `![підпис](шлях)` |
| `jira` | `summary`, `summaryByDev{}`, `outro`, `attachments` | абзац зверху, рядок наприкінці |

## Що потрапляє в коментар

Формат — з пам'яті (`feedback_jira_comment_*`): txt, розділювач `->`, єдина розмітка —
`*заголовок*` над нумерованим списком, наскрізна нумерація.

1. абзац `jira.summary`;
2. `*Виправлено*` — дефекти, виправлені **в останньому прогоні**;
3. `*Помилки*` / `*Подзадачі*` — відкриті дефекти: Кроки / Фактично / Очікувано;
4. пройдені кейси за групами (`Passed`, крім `jira: false`);
5. `jira.outro` і рядок про вкладення.

Без стендів, дат і логів — `build.js` попереджає, якщо бачить їх поза «Кроки».

## Що перевіряє

Невідомий статус, Passed без доказу й нотатки, файл доказу, якого нема на диску,
посилання на неіснуючий дефект чи прогін, відкритий дефект без Кроки/Фактично/Очікувано,
fixed без `fixedIn`. Попередження не зупиняють генерацію; `--check` повертає код 1.

`bugs.md` лишається довгою формою дефекту (усі URL, коди, докази), `questions.md` — питаннями.
