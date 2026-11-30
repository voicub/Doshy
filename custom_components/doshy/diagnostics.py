"""What the integration knows about its link to Doshy, as plain data and plain words: why the browser has no ingress address, what to do about it, and the block the owner pastes
when asking for help. No Home Assistant imports, so tests can load it on its own.

Everything here is the one place the reasons are decided and worded: the card and the bridge page (www/) show what ``answer_fields`` returns instead of keeping texts of their own.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from .dashboards import DoshyIndex, IngressInfo

NOT_ASKED = "not_asked"  # Doshy has not been asked yet (Home Assistant has just started)
INDEX_OK = "ok"

# ``reason`` values: "ok" (an ingress address is known), "off" (the owner switched it off), "not_asked", "index_<code>" (the question to Doshy failed: cannot_connect, no_index,
# invalid_index), then what Doshy itself said in ``ingressError`` (not_addon, supervisor_unreachable, supervisor_timeout, supervisor_http_<status>, supervisor_bad_body,
# no_ingress, bad_ingress_url), or "no_ingress_info" (Doshy answered with neither: an add-on older than 0.4.2, which could not read the Supervisor's answer).
REASON_OK = "ok"
REASON_OFF = "off"
REASON_NO_INFO = "no_ingress_info"

# {direct} is Doshy's own address (what the card would use without ingress), {code} the reason code.
_TEXTS: tuple[tuple[str, str, str], ...] = (
    (
        REASON_OFF,
        "Opening Doshy through Home Assistant is switched off",
        "Switch it on in Settings, Devices and services, Doshy, Configure, The main Doshy entry (Open Doshy through Home Assistant when it runs as an add-on). "
        "Until then Doshy is shown at {direct}, and a browser blocks an http address inside an https page.",
    ),
    (
        NOT_ASKED,
        "Home Assistant has not heard from Doshy yet",
        "The integration was just started and has not asked Doshy for its address. Wait a moment: this page asks again by itself.",
    ),
    (
        "index_cannot_connect",
        "Home Assistant cannot reach Doshy at {direct}",
        "Check that the Doshy add-on is running (Settings, Add-ons) and that the address in the integration is right (Settings, Devices and services, Doshy, Reconfigure). "
        "Home Assistant uses that address from its own side, so it may be http.",
    ),
    (
        "index_no_index",
        "The Doshy at {direct} is too old",
        "It does not list its dashboards. Update the Doshy add-on to 0.4.2 or newer.",
    ),
    (
        "index_invalid_index",
        "The address in the integration is not Doshy",
        "{direct} answered, but not with Doshy's list. Check the address (Settings, Devices and services, Doshy, Reconfigure).",
    ),
    (
        "not_addon",
        "Doshy does not run as a Home Assistant add-on",
        "It found no add-on token, so there is no route through Home Assistant. Install the Doshy add-on (Settings, Add-ons), "
        "or serve Doshy over https and give the card that address in its url option.",
    ),
    (
        "supervisor_",
        "Doshy could not read its own address from the Supervisor ({code})",
        "Restart the Doshy add-on. If it stays like this, look at the Supervisor log (Settings, System, Logs) and update Home Assistant.",
    ),
    (
        "no_ingress",
        "The Supervisor says the Doshy add-on has no ingress address",
        "Update the Doshy add-on to 0.4.2 or newer (older ones declared an entry the Supervisor turned into an address Doshy could not read), then restart it.",
    ),
    (
        "bad_ingress_url",
        "The Supervisor gave Doshy an ingress address it could not read",
        "Update the Doshy add-on to 0.4.2 or newer and, if it stays, report the code {code}.",
    ),
    (
        REASON_NO_INFO,
        "Doshy did not say where Home Assistant serves it",
        "The Doshy add-on is older than 0.4.2 (0.4.1 could not read the Supervisor's answer and said nothing). Update the add-on (Settings, Add-ons, Doshy), then reload this page.",
    ),
)


@dataclass(frozen=True)
class Probe:
    """What the last question to Doshy (``GET /api/index``) came back with."""

    index: str = NOT_ASKED  # "ok", a DoshyIndexError code (cannot_connect, no_index, invalid_index) or "not_asked"
    doshy_version: str = ""
    ingress_error: str | None = None
    mobile: int = 0
    plans: int = 0


def probe_answered(index: DoshyIndex) -> Probe:
    return Probe(INDEX_OK, index.version, index.ingress_error, len(index.mobile), len(index.dashboards) - len(index.mobile))


def probe_failed(code: str, before: Probe) -> Probe:
    """A question that got no answer: the version seen last time stays, the rest says nothing new."""
    return Probe(code, before.doshy_version, None, before.mobile, before.plans)


def ingress_reason(use_ingress: bool, known: bool, probe: Probe) -> str:
    """Why the browser has, or has not, an ingress address (see the list at the top)."""
    if not use_ingress:
        return REASON_OFF
    if known:
        return REASON_OK
    if probe.index == NOT_ASKED:
        return NOT_ASKED
    if probe.index != INDEX_OK:
        return f"index_{probe.index}"
    return probe.ingress_error or REASON_NO_INFO


def is_transient(reason: str) -> bool:
    """A reason that may go away by itself within a minute (Home Assistant or the add-on is still starting, the Supervisor was slow): worth asking again soon."""
    return reason in (NOT_ASKED, "index_cannot_connect") or reason.startswith("supervisor_")


def explain(reason: str, direct: str) -> dict[str, str] | None:
    """``{head, text}`` in plain words for a reason, or None when an ingress address is known."""
    if reason == REASON_OK:
        return None
    for prefix, head, text in _TEXTS:
        if reason == prefix or (prefix.endswith("_") and reason.startswith(prefix)):
            return {"head": head.format(direct=direct, code=reason), "text": text.format(direct=direct, code=reason)}
    return {"head": "Doshy has no ingress address", "text": f"The reason code is {reason}. Update the Doshy add-on and the integration, then reload this page."}


def detail_line(use_ingress: bool, known: bool, reason: str, probe: Probe, integration: str | None) -> str:
    """The short machine-readable line the owner can copy, e.g. ``doshy: ingress=missing reason=supervisor_unreachable index=ok addon=0.4.2 integration=0.4.2``.
    The page that shows it adds what only the browser knows (session, page, card)."""
    state = "off" if not use_ingress else "present" if known else "missing"
    parts = [f"ingress={state}", f"reason={reason}", f"index={probe.index}"]
    if probe.doshy_version:
        parts.append(f"addon={probe.doshy_version}")
    if integration:
        parts.append(f"integration={integration}")
    return "doshy: " + " ".join(parts)


def answer_fields(base_url: str, use_ingress: bool, ingress: IngressInfo | None, probe: Probe, integration: str | None) -> dict[str, Any]:
    """The state fields of the ``doshy/config`` answer (added to ``dashboards.config_answer``)."""
    known = ingress is not None
    reason = ingress_reason(use_ingress, known, probe)
    return {
        "use_ingress": use_ingress,
        "reason": reason,
        "transient": is_transient(reason) and use_ingress and not known,
        "index": probe.index,
        "doshy_version": probe.doshy_version,
        "integration": integration,
        "problem": explain(reason, base_url),
        "detail": detail_line(use_ingress, known, reason, probe, integration),
    }


def report_lines(
    base_url: str,
    use_ingress: bool,
    ingress: IngressInfo | None,
    probe: Probe,
    integration: str | None,
    panels: Iterable[Mapping[str, Any]],
) -> list[str]:
    """The block ``doshy/diagnostics`` returns: the detail line first, then a sentence per step. The ingress path (its token) is never printed."""
    known = ingress is not None
    reason = ingress_reason(use_ingress, known, probe)
    lines = [detail_line(use_ingress, known, reason, probe, integration)]
    lines.append(f"address: {base_url} (open through Home Assistant: {'on' if use_ingress else 'off'})")
    if probe.index == INDEX_OK:
        lines.append(f"index: ok (Doshy {probe.doshy_version or 'unknown version'}, {probe.mobile} mobile dashboards, {probe.plans} plans)")
    else:
        lines.append(f"index: {probe.index}")
    if ingress is not None:
        lines.append(f"ingress: present (add-on {ingress.slug or 'slug unknown'})")
    else:
        problem = explain(reason, base_url)
        lines.append(f"ingress: missing, {problem['head'] if problem else reason}")
        if problem:
            lines.append(f"what to do: {problem['text']}")
    listed = [f"{p['path']} ({'bridge' if p['bridge'] else 'direct'})" for p in panels]
    lines.append("panels: " + (", ".join(listed) if listed else "none"))
    lines.append("session: made in the browser, see the page's own lines")
    return lines
