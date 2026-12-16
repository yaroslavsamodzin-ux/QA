import os

import pytest
from appium import webdriver
from appium.options.android import UiAutomator2Options
from dotenv import load_dotenv

load_dotenv()


def _server_url() -> str:
    host = os.getenv("APPIUM_HOST", "127.0.0.1")
    port = os.getenv("APPIUM_PORT", "4723")
    return f"http://{host}:{port}"


@pytest.fixture(scope="session")
def appium_options() -> UiAutomator2Options:
    options = UiAutomator2Options()
    options.platform_name = "Android"
    options.automation_name = "UiAutomator2"
    options.device_name = os.getenv("DEVICE_NAME", "Android Emulator")

    version = os.getenv("PLATFORM_VERSION")
    if version:
        options.platform_version = version

    app = os.getenv("APP")
    if app:
        options.app = os.path.abspath(app)
    else:
        options.app_package = os.getenv("APP_PACKAGE", "com.android.settings")
        options.app_activity = os.getenv("APP_ACTIVITY", ".Settings")

    options.new_command_timeout = 120
    options.auto_grant_permissions = True
    return options


@pytest.fixture
def driver(appium_options):
    drv = webdriver.Remote(_server_url(), options=appium_options)
    drv.implicitly_wait(10)
    yield drv
    drv.quit()
