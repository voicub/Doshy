# Real Home Assistant tests

`python3.13 -m venv .venv && .venv/bin/pip install pytest-homeassistant-custom-component` then `.venv/bin/pytest tests/real_ha -q`.
They import the integration into an actual Home Assistant (config flow, options flow forms with their real selectors, websocket commands, unload). Not part of `npm test` (the install is large); run before releasing the integration.
