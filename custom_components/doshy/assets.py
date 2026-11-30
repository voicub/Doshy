"""Serves ``www/`` at ``/doshy-card/`` (the card, its helper modules, the bridge page): every answer says ``no-cache``, so the browser asks again each time and a file changed by a HACS update
(or a helper module, which no ``?v=`` is on) is never read from an old copy. An unchanged file is still a cheap 304: aiohttp's ``FileResponse`` sends the validators."""

from __future__ import annotations

from pathlib import Path

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant

from .const import CARD_URL_BASE

NO_CACHE = {"Cache-Control": "no-cache"}


def resolve(root: Path, name: str) -> Path | None:
    """The file below ``root`` that ``name`` names, or None: not a file, or outside ``root`` (``..``, a link out, a null byte)."""
    try:
        path = (root / name).resolve()
    except (OSError, ValueError):
        return None
    return path if root in path.parents and path.is_file() else None


class CardFilesView(HomeAssistantView):
    """GET ``/doshy-card/<path>``. No login (the card's files hold no data and are loaded as a module by every page, like a static path would be)."""

    url = f"{CARD_URL_BASE}/{{path:.*}}"
    name = "doshy:card-files"
    requires_auth = False

    def __init__(self, hass: HomeAssistant, root: Path) -> None:
        self._hass = hass
        self._root = root.resolve()

    async def get(self, request: web.Request, path: str) -> web.StreamResponse:
        found = await self._hass.async_add_executor_job(resolve, self._root, path)  # stat and resolve touch the disk
        if found is None:
            raise web.HTTPNotFound
        return web.FileResponse(found, headers=NO_CACHE)
