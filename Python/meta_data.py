"""Спільні дані для тестів: локатори, тестові значення, таймаути, словники.

Аналог meta_data.ts з Playwright-проєкту. У Python `export` не потрібен —
усе, що оголошене тут на верхньому рівні, видно через import:

    from meta_data import SELECTOR, TIMEOUTS, TEST_DATA
"""

from appium.webdriver.common.appiumby import AppiumBy

# ---------------------------------------------------------------------------
# Тестові дані. У JS було const TEST_DATA = {...} — тут це звичайний dict.
# Звертання через дужки: TEST_DATA["settings_package"], а не через крапку.
# ---------------------------------------------------------------------------
TEST_DATA = {
    "settings_package": "com.android.settings",
    "settings_activity": ".Settings",
    "chrome_package": "com.android.chrome",
    "demo_url": "https://www.foxtrot.com.ua/",
}

# ---------------------------------------------------------------------------
# Таймаути в секундах. В Appium/Selenium вони саме в секундах,
# на відміну від Playwright, де мілісекунди.
# ---------------------------------------------------------------------------
TIMEOUTS = {
    "short": 3,
    "medium": 10,
    "long": 30,
}

# ---------------------------------------------------------------------------
# Локатори.
# В Appium локатор — це пара (стратегія, значення), тому тут кортежі,
# а не просто рядки як у Playwright. Кортеж — той самий список,
# але незмінний: пишеться круглими дужками.
#
# Розпаковується зірочкою прямо у виклик:
#     driver.find_element(*SELECTOR["settings"]["search"])
# ---------------------------------------------------------------------------
SELECTOR = {
    "settings": {
        "search": (AppiumBy.ACCESSIBILITY_ID, "Search settings"),
        "title": (AppiumBy.ID, "com.android.settings:id/homepage_title"),
        "any_clickable": (AppiumBy.ANDROID_UIAUTOMATOR, "new UiSelector().clickable(true)"),
        "recycler": (AppiumBy.CLASS_NAME, "androidx.recyclerview.widget.RecyclerView"),
    },
    "common": {
        # XPath за текстом — найчастіший спосіб знайти будь-що на екрані
        "by_text": (AppiumBy.XPATH, '//*[@text="{}"]'),
        "ok_button": (AppiumBy.ID, "android:id/button1"),
        "cancel_button": (AppiumBy.ID, "android:id/button2"),
        "permission_allow": (
            AppiumBy.ID,
            "com.android.permissioncontroller:id/permission_allow_button",
        ),
    },
}

# ---------------------------------------------------------------------------
# Словники синонімів — той самий підхід, що в SYNONYMS з meta_data.ts.
# Вкладені dict працюють точно як вкладені об'єкти в JS.
# ---------------------------------------------------------------------------
SYNONYMS = {
    "palivo": {
        "electro": ["електро", "электро", "electric", "ev"],
        "dizel": ["дизель", "diesel"],
        "benzin": ["бензин", "petrol", "gasoline"],
    },
    "privod": {
        "AWD": ["повний привід", "полный привод", "4wd", "4x4", "awd"],
        "FWD": ["передній привід", "передний привод", "fwd"],
        "RWD": ["задній привід", "задний привод", "rwd"],
    },
}


# ---------------------------------------------------------------------------
# Функції. def замість function, двокрапка замість фігурних дужок,
# тіло — з відступом. Підказки типів (: str, -> str) необов'язкові,
# Python їх не перевіряє, але Pylance у VS Code підсвітить помилку.
# ---------------------------------------------------------------------------
def normalize(value: str, group: str) -> str | None:
    """Звести сире значення зі сторінки до канонічного ключа.

    normalize("Полный привод", "privod")  ->  "AWD"
    normalize("щось інше", "privod")       ->  None
    """
    if not value:
        return None

    cleaned = value.strip().lower()

    # .items() віддає пару ключ-значення, як Object.entries() у JS
    for canonical, variants in SYNONYMS.get(group, {}).items():
        if cleaned in variants:
            return canonical

    return None


def text_locator(text: str) -> tuple[str, str]:
    """Локатор для пошуку елемента за точним текстом.

    driver.find_element(*text_locator("Network & internet"))
    """
    by, template = SELECTOR["common"]["by_text"]
    return by, template.format(text)


# ---------------------------------------------------------------------------
# Класи. __init__ — це constructor, self — це this (але пишеться явно).
# Такий клас зручний як Page Object: екран застосунку і дії над ним.
# ---------------------------------------------------------------------------
class SettingsScreen:
    """Приклад Page Object для екрана налаштувань Android."""

    def __init__(self, driver):
        self.driver = driver

    def open_search(self):
        self.driver.find_element(*SELECTOR["settings"]["search"]).click()
        return self  # повертаємо себе, щоб можна було чіпляти виклики ланцюжком

    def tap_by_text(self, text: str):
        self.driver.find_element(*text_locator(text)).click()
        return self

    @property
    def visible_texts(self) -> list[str]:
        """Звертається як атрибут, без дужок: screen.visible_texts

        Це те саме, що get visible_texts() у класі JavaScript.
        """
        elements = self.driver.find_elements(AppiumBy.XPATH, "//*[@text]")
        return [e.get_attribute("text") for e in elements]


# ---------------------------------------------------------------------------
# Цей блок виконується тільки при прямому запуску файлу
# (python meta_data.py), але не при import. Аналог require.main === module.
# Зручно тримати тут швидкі перевірки.
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    print(normalize("Полный привод", "privod"))  # AWD
    print(normalize("дизель", "palivo"))  # dizel
    print(text_locator("Wi-Fi"))
