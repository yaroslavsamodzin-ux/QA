# Python + Appium (Android)

Ізольоване Python-оточення для мобільних автотестів. Усе живе тут, у `D:\QA\Python`.

## Що встановлено

| Компонент | Версія | Де |
|---|---|---|
| Python | 3.14.0 | `C:\Users\Admin\AppData\Local\Programs\Python\Python314` |
| venv | — | `D:\QA\Python\.venv` (усі пакети тільки тут) |
| Appium server | 3.7.0 | глобально через npm |
| Драйвер uiautomator2 | 8.7.0 | `C:\Users\Admin\.appium` |
| JDK (Temurin) | 17.0.20.1 | `C:\Users\Admin\Java\jdk-17.0.20.1+1` |
| Android SDK | platform-tools 36.0.0 | `C:\Users\Admin\AppData\Local\Android\Sdk` |
| Appium-Python-Client | 6.0.6 | у venv |

Змінні середовища (User): `JAVA_HOME`, `ANDROID_HOME`, `ANDROID_SDK_ROOT`,
а в `PATH` додані `jdk\bin`, `platform-tools`, `emulator`, `cmdline-tools\latest\bin`.

## Структура

```
Python/
  .venv/            ізольоване оточення
  tests/            тести
  apps/             .apk під тестування (у git не йдуть)
  conftest.py       фікстури: driver, appium_options
  pytest.ini        налаштування pytest
  .env              параметри пристрою (з .env.example)
  requirements.txt
```

## Як запускати

1. **Емулятор** — `emulator -avd Medium_Phone_API_36.1`
   (або палітра VS Code → `Tasks: Run Task` → `Android: запустити емулятор`).
   Перевірити: `adb devices -l` — має бути `device`, не `offline`.
2. **Сервер Appium** — `appium` (або таск `Appium: запустити сервер`).
   Слухає `http://127.0.0.1:4723`.
3. **Тести** — панель Testing у VS Code, або:
   ```powershell
   cd D:\QA\Python
   .\.venv\Scripts\Activate.ps1
   pytest -m smoke
   ```
   Звіт лягає в `report.html`.

## Налаштування пристрою

Правиться в `.env`:

- `DEVICE_NAME` — як у `adb devices` (напр. `emulator-5554`) або назва AVD.
- `APP` — шлях до `.apk`; якщо порожній, беруться `APP_PACKAGE` + `APP_ACTIVITY`
  вже встановленого додатка.
- Пакет/активність реального додатка: `adb shell dumpsys window | findstr mCurrentFocus`.

## Корисне

- Перевірка оточення: `appium driver doctor uiautomator2`.
- Інспектор елементів: [Appium Inspector](https://github.com/appium/appium-inspector/releases),
  Remote Path `/`, порт `4723`.
- Опційно (не обов'язково): `bundletool.jar` для `.aab`, `ffmpeg` для запису екрана.
