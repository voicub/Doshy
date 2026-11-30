#!/usr/bin/env python3
"""The Doshy integration's real code (custom_components/doshy: setup, PanelSync, the ``doshy/config`` and ``doshy/diagnostics`` handlers), run on the stand-ins of tests/ha_stubs.py
(not a real Home Assistant) against a REAL Doshy server over HTTP. scripts/ingress-simulator.mjs starts it (``--integration``) so the browser, the card and the bridge page get exactly
the answers the integration would give, with its real start-up refresh, on-demand questions and retry timers.

    python3 scripts/ingress-integration.py --url http://127.0.0.1:3200 [--options '{"use_ingress": false}'] [--resolve doshy.test=127.0.0.1]

``--resolve`` lets a made-up host name stand for the Doshy server (the integration's address is then not a loopback one, which is what makes an https page refuse it as mixed content).

stdin: one JSON object per line, ``{"id": 1, "type": "doshy/config", "refresh": false}`` or ``{"id": 2, "type": "doshy/diagnostics"}``.
stdout: ``{"event": "ready"}`` once set up, then ``{"id": 1, "result": ...}`` or ``{"id": 1, "error": {"code", "message"}}`` per line. stderr: what it asked of Doshy (one line each).
"""

import argparse
import asyncio
import json
import pathlib
import socket
import sys
import threading
import urllib.error
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / "tests"))
import ha_stubs  # noqa: E402

pkg = ha_stubs.install()
from custom_components.doshy import _ws_config, _ws_diagnostics, async_setup, async_setup_entry, panels  # noqa: E402

HANDLERS = {"doshy/config": _ws_config, "doshy/diagnostics": _ws_diagnostics}


class RealSession:
    """``session.get`` over real HTTP (what aiohttp's client session does in Home Assistant)."""

    def get(self, url, timeout=None):
        total = timeout.total if timeout else 5

        class _Context:
            async def __aenter__(self_inner):
                def fetch():
                    try:
                        with urllib.request.urlopen(url, timeout=total) as response:
                            return response.status, response.read(panels.INDEX_MAX_BYTES + 1)
                    except urllib.error.HTTPError as err:
                        return err.code, b""
                    except (urllib.error.URLError, TimeoutError, OSError) as err:
                        raise ha_stubs.ClientError(str(err)) from err

                status, body = await asyncio.get_running_loop().run_in_executor(None, fetch)
                print(f"asked {url} -> {status} (wait {total}s)", file=sys.stderr, flush=True)
                return ha_stubs.FakeResponse(status, body)

            async def __aexit__(self_inner, *exc):
                return None

        return _Context()


def real_call_later(hass, delay, action):
    """``async_call_later`` with a real timer."""
    handle = asyncio.get_running_loop().call_later(delay, lambda: asyncio.ensure_future(action(None)))
    print(f"retry planned in {delay}s", file=sys.stderr, flush=True)
    return handle.cancel


async def answer(hass, message):
    connection = ha_stubs.FakeConnection()
    handler = HANDLERS.get(message.get("type"))
    if handler is None:
        return {"id": message.get("id"), "error": {"code": "unknown_command", "message": "Unknown command."}}
    await handler(hass, connection, {"refresh": False, **message})
    if connection.errors:
        code, text = connection.errors[0]
        return {"id": message["id"], "error": {"code": code, "message": text}}
    return {"id": message["id"], "result": connection.results[0]}


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", required=True)
    parser.add_argument("--options", default="{}")
    parser.add_argument("--resolve", default="")
    args = parser.parse_args()

    if args.resolve:
        name, _, address = args.resolve.partition("=")
        real_getaddrinfo = socket.getaddrinfo
        socket.getaddrinfo = lambda host, *a, **kw: real_getaddrinfo(address if host == name else host, *a, **kw)

    panels.async_call_later = real_call_later
    hass = ha_stubs.FakeHass()
    hass.session = RealSession()
    entry = ha_stubs.FakeEntry(args.url, json.loads(args.options))
    hass.entries.append(entry)
    await async_setup(hass, {})
    await async_setup_entry(hass, entry)
    print(json.dumps({"event": "ready"}), flush=True)

    loop = asyncio.get_running_loop()
    lines: asyncio.Queue[str | None] = asyncio.Queue()

    def read_stdin() -> None:
        for line in sys.stdin:
            loop.call_soon_threadsafe(lines.put_nowait, line)
        loop.call_soon_threadsafe(lines.put_nowait, None)

    threading.Thread(target=read_stdin, daemon=True).start()

    async def reply(line: str) -> None:
        print(json.dumps(await answer(hass, json.loads(line))), flush=True)

    while (line := await lines.get()) is not None:
        asyncio.ensure_future(reply(line))


if __name__ == "__main__":
    asyncio.run(main())
