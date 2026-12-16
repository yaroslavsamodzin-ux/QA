import pytest
from appium.webdriver.common.appiumby import AppiumBy
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

# Те саме, що import { SELECTOR, TIMEOUTS } from './meta_data' у TypeScript.
# Крапка з комою не потрібна, фігурні дужки теж.
from meta_data import SELECTOR, TIMEOUTS, normalize


@pytest.mark.android
@pytest.mark.smoke
def test_app_starts(driver):
    """Додаток піднявся і сесія жива."""
    assert driver.session_id
    assert driver.capabilities["platformName"].lower() == "android"


@pytest.mark.android
@pytest.mark.smoke
def test_screen_has_content(driver):
    """На екрані є хоч один елемент — перевірка, що ієрархія читається."""
    elements = driver.find_elements(AppiumBy.XPATH, "//*")
    assert len(elements) > 1, "Екран порожній — імовірно, додаток не стартував"


@pytest.mark.android
def test_find_by_ui_selector(driver):
    """Пошук через локатор із meta_data і явне очікування."""
    wait = WebDriverWait(driver, TIMEOUTS["medium"])

    # Зірочка розпаковує кортеж (стратегія, значення) у два аргументи.
    # У JS це був би spread: EC.presence_of_element_located(...SELECTOR.x)
    element = wait.until(
        EC.presence_of_element_located(SELECTOR["settings"]["any_clickable"])
    )
    assert element.is_displayed()


@pytest.mark.smoke
def test_normalize_synonyms():
    """Чистий юніт-тест без пристрою — перевіряє функцію з meta_data."""
    assert normalize("Полный привод", "privod") == "AWD"
    assert normalize("  ДИЗЕЛЬ  ", "palivo") == "dizel"
    assert normalize("щось невідоме", "privod") is None
    assert normalize("", "privod") is None
