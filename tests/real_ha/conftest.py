"""Real Home Assistant tests (pytest-homeassistant-custom-component), the only tests that import the integration into an actual Home Assistant.
The stand-ins of tests/ha_stubs.py accept anything; the real selectors, config entries and websocket API do not. Run: tests/real_ha/README.md."""

import pathlib

import pytest
import pytest_homeassistant_custom_component as harness

ROOT = pathlib.Path(__file__).resolve().parents[2]
pytest_plugins = "pytest_homeassistant_custom_component"

# the harness looks for custom integrations in its own testing_config folder: link ours in (a dev-time symlink in the venv, not in the repo)
_LINK = pathlib.Path(harness.__file__).parent / "testing_config" / "custom_components" / "doshy"
if not _LINK.exists():
    _LINK.parent.mkdir(parents=True, exist_ok=True)
    _LINK.symlink_to(ROOT / "custom_components" / "doshy", target_is_directory=True)


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield
