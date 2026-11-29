import contextlib
import fcntl
import json
import logging
import os
from pathlib import Path
import socket
import sys
import time

from playwright.sync_api import sync_playwright
from samsungframetv.art import SamsungTVArt

ROOT = Path("/state")
STATE = ROOT / "art.json"
TV = os.environ["FRAME_TV_HOST"]
BASE = os.environ.get("FRAME_DASHBOARD_URL", "http://127.0.0.1:4321").rstrip("/")
logging.disable(logging.CRITICAL)


def render():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/usr/bin/chromium", args=["--disable-dev-shm-usage"])
        page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=2,
                                timezone_id="Europe/Oslo")
        # Authenticate only requests to the dashboard API.
        def authorize(route):
            route.continue_(headers={**route.request.headers, "Authorization":
                                     "Bearer " + (ROOT / "read-key").read_text().strip()})
        page.route(BASE + "/api/**", authorize)
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_function("document.querySelector('.art.is-in') && document.querySelector('#painting').naturalWidth > 0 && document.querySelector('#eyebrow').textContent && document.querySelector('#notice').hidden")
        page.evaluate("document.fonts.ready")
        page.evaluate(Path("/worker/clock.js").read_text())
        page.wait_for_timeout(1200)
        tmp = ROOT / "preview.next.jpg"
        page.screenshot(path=tmp, type="jpeg", quality=91, animations="disabled")
        tmp.replace(ROOT / "preview.jpg")
        browser.close()


def save(state):
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state))
    tmp.replace(STATE)


def sync(preview=False, stage=False):
    if preview:
        render()
        print("Rendered 3840x2160 dashboard with analog clock")
        return
    try:
        with socket.create_connection((TV, 8002), timeout=2):
            pass
    except OSError:
        print("TV unavailable; skipped")
        return
    art = SamsungTVArt(TV, name="Frame Dashboard (Zima)", port=8002,
                       token_file=str(ROOT / "token"), timeout=12)
    with contextlib.closing(art):
        mode = art.get_artmode()
        state = json.loads(STATE.read_text()) if STATE.exists() else {}
        if mode != "on" and state.get("current") and not stage:
            print("TV outside Art Mode; skipped")
            return
        def inventory():
            return {row["content_id"]: row for row in art.available("MY-C0002")}
        items = inventory()
        if not state:
            state = {"original": art.get_current()["content_id"], "protected": list(items),
                     "owned": [], "brightness": art.get_brightness()}
            save(state)
        # A disconnected upload may already exist. Avoid generating duplicate photos.
        if state.get("uploading"):
            new_ids = set(items) - set(state["before"])
            if new_ids:
                raise RuntimeError("Unconfirmed upload; inspect before retrying")
            if time.time() - state["uploading"] < 90:
                return
            state.pop("uploading")
        image = state.get("pending")
        if image not in items:
            render()
            state.update(before=list(items), uploading=time.time())
            save(state)
            image = art.upload(str(ROOT / "preview.jpg"), matte="none", portrait_matte="none")
            if not image or image in items or image in state["protected"]:
                raise RuntimeError("Could not verify new upload identity")
            state["owned"].append(image)
            state.update(pending=image)
            state.pop("uploading")
            save(state)
        # Selection alone can advance get_current() while the panel keeps the old photo.
        # Check again after rendering and uploading so normal viewing stays uninterrupted.
        display_now = art.get_artmode() == "on"
        art.select_image(image, show=display_now)
        for _ in range(6):
            if art.get_current()["content_id"] == image:
                break
            time.sleep(1)
        else:
            raise RuntimeError("TV has not confirmed artwork selection")
        if str(art.get_brightness()) != "0":
            art.set_brightness("0")
        if str(art.get_brightness()) != "0":
            raise RuntimeError("Brightness read-back failed")
        state.update(current=image, pending=None)
        save(state)
        for old in list(state["owned"]):
            if old == image or old in state["protected"]:
                continue
            if old in items and not art.delete(old):
                raise RuntimeError("Old snapshot cleanup failed")
            state["owned"].remove(old)
            save(state)
        print("Dashboard artwork selected; display requested:", display_now, "; Art Mode brightness 0", flush=True)
        return True


if __name__ == "__main__":
    os.umask(0o077)
    watch = "--watch" in sys.argv
    while True:
        updated = False
        try:
            with (ROOT / "lock").open("a") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                updated = sync("--preview" in sys.argv, "--stage" in sys.argv)
        except Exception as exc:
            # Third-party exceptions may contain tokens.
            print("Art sync failed:", type(exc).__name__, str(exc) if type(exc) is RuntimeError else "", flush=True)
            if not watch:
                sys.exit(1)
        if not watch:
            break
        time.sleep(300 - time.time() % 300 if updated else 30)
