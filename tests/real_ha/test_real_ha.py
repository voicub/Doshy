import json

from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import CONF_URL
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import config_validation as cv
from pytest_homeassistant_custom_component.common import MockConfigEntry
from voluptuous_serialize import convert

DOMAIN = "doshy"
BASE = "http://doshy.test:3000"
INDEX = {"app": "doshy", "version": "0.4.2", "mobile": [], "plans": [{"id": 1, "name": "Home", "icon": "house"}], "defaultPlanId": 1}


def _mock_index(aioclient_mock, **extra):
    aioclient_mock.get(f"{BASE}/api/index", text=json.dumps({**INDEX, **extra}))
    aioclient_mock.get(BASE, text="ok")  # the address form probes the page itself


async def _setup(hass: HomeAssistant, aioclient_mock) -> MockConfigEntry:
    _mock_index(aioclient_mock)
    entry = MockConfigEntry(domain=DOMAIN, data={CONF_URL: BASE}, title="Doshy")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_the_integration_imports_and_loads(hass, aioclient_mock):
    entry = await _setup(hass, aioclient_mock)
    assert entry.state is ConfigEntryState.LOADED


async def test_unload(hass, aioclient_mock):
    entry = await _setup(hass, aioclient_mock)
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.NOT_LOADED


async def test_config_flow_asks_for_the_address(hass, aioclient_mock):
    _mock_index(aioclient_mock)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {CONF_URL: BASE})
    assert result["type"] is FlowResultType.CREATE_ENTRY


async def test_every_options_step_builds_its_form(hass, aioclient_mock):
    entry = await _setup(hass, aioclient_mock)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.MENU
    for step in result["menu_options"]:
        flow = await hass.config_entries.options.async_init(entry.entry_id)
        shown = await hass.config_entries.options.async_configure(flow["flow_id"], {"next_step_id": step})
        assert shown["type"] in (FlowResultType.FORM, FlowResultType.MENU, FlowResultType.ABORT, FlowResultType.CREATE_ENTRY), step
        if shown["type"] is FlowResultType.FORM:
            convert(shown["data_schema"], custom_serializer=cv.custom_serializer)  # the form Home Assistant sends to the browser


async def test_websocket_commands_answer(hass, aioclient_mock, hass_ws_client):
    await _setup(hass, aioclient_mock)
    client = await hass_ws_client(hass)
    for n, cmd in enumerate(("doshy/config", "doshy/card_defaults", "doshy/diagnostics", "doshy/index"), start=1):
        await client.send_json({"id": n, "type": cmd})
        reply = await client.receive_json()
        assert reply["success"], (cmd, reply)


async def test_panels_for_chosen_dashboards_over_ingress(hass, aioclient_mock):
    """Add-on mode: the index carries the ingress path; chosen dashboards get panels (one hidden from the sidebar), all registered with the real frontend."""
    token = "abcdef0123456789abcdef0123456789"
    aioclient_mock.get(
        f"{BASE}/api/index",
        text=json.dumps({**INDEX, "mobile": [{"id": 3, "name": "Kids", "icon": "house"}, {"id": 4, "name": "Hall", "icon": "house"}], "ingress": f"/api/hassio_ingress/{token}", "addonSlug": "1a2b3c4d_doshy"}),
    )
    aioclient_mock.get(BASE, text="ok")
    options = {"dashboards": {"m3": {"name": "Kids", "doshy_icon": "house", "show_in_sidebar": True, "require_admin": False}, "m4": {"name": "Hall", "doshy_icon": "house", "show_in_sidebar": False, "require_admin": False}}}
    entry = MockConfigEntry(domain=DOMAIN, data={CONF_URL: BASE}, options=options, title="Doshy")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    panels = hass.data["frontend_panels"]
    shown = {p: v for p, v in panels.items() if p.startswith("doshy")}
    assert shown, list(panels)
    assert all(v.sidebar_title or v.frontend_url_path for v in shown.values())
    assert any(v.sidebar_title is None for v in shown.values())  # the hidden dashboard and the diagnostics page are not listed
