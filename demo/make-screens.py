"""Draws the three demo screenshots of the fictional Pantry app.

    python demo/make-screens.py      # needs Python Playwright and Google Chrome

A dev-only step, run once; the PNGs and boxes.json it writes are committed, so the
demo itself never needs Playwright. Every string a case's card read off the screen
is an element marked data-text; its box (in image pixels) goes into boxes.json so
the report can highlight it.
"""
import json
from html import escape
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
SCALE = 3                       # 393 x 852 points -> 1179 x 2556 pixels

CSS = """
*{box-sizing:border-box;margin:0}
body{width:393px;height:852px;background:#F6F7F5;font:16px/1.35 -apple-system,"SF Pro Text",system-ui,sans-serif;color:#1B1F1D;overflow:hidden;position:relative}
.status{height:54px;display:flex;justify-content:space-between;align-items:flex-end;padding:0 28px 8px;font-weight:600;font-size:16px}
.title{font-size:32px;font-weight:700;padding:14px 20px 6px;letter-spacing:-.4px}
.row{margin:10px 16px;padding:14px 16px;background:#fff;border-radius:14px;box-shadow:0 1px 0 #E5E8E6}
.muted{color:#6B7570;font-size:14px}
.section{padding:22px 20px 6px;font-size:13px;font-weight:600;color:#6B7570;text-transform:uppercase;letter-spacing:.6px}
.ghost{height:46px;margin:8px 16px;border-radius:12px;background:#ECEFED}
.spin{display:inline-block;width:16px;height:16px;border:2px solid #C9D1CD;border-top-color:#0B3B2E;border-radius:50%;margin-right:10px;vertical-align:-3px}
.input{color:#8A938F}
.item{display:flex;justify-content:space-between}
.camera{margin:14px 16px;height:420px;border-radius:18px;background:#1C2321;position:relative;overflow:hidden}
.camera .code{position:absolute;left:96px;top:170px;width:170px;height:90px;background:repeating-linear-gradient(90deg,#E8ECEA 0 3px,transparent 3px 6px,#E8ECEA 6px 7px,transparent 7px 11px);opacity:.85}
.camera .frame{position:absolute;left:70px;top:140px;width:222px;height:150px;border:3px solid #D3F2E4;border-radius:14px}
.banner{margin:12px 16px;padding:14px 16px;border-radius:14px;background:#FDECEC;color:#9B1C1C;font-weight:600}
.button{margin:6px 16px;padding:15px;border-radius:14px;background:#0B3B2E;color:#D3F2E4;text-align:center;font-weight:600}
.tabs{position:absolute;bottom:0;left:0;right:0;height:84px;background:#fff;border-top:1px solid #E5E8E6;display:flex;justify-content:space-around;padding-top:12px;font-size:11px;color:#8A938F}
.tabs b{color:#0B3B2E}
.tag{position:absolute;top:60px;right:14px;font:600 10px/1 system-ui;letter-spacing:.6px;text-transform:uppercase;color:#4FA383;border:1px solid #4FA383;border-radius:999px;padding:4px 8px}
"""

T = lambda s, cls="": f'<span data-text="{escape(s)}" class="{cls}">{escape(s)}</span>'


def tabs(active):
    names = ["Pantry", "List", "Scan"]
    return '<div class="tabs">' + "".join(f"<{'b' if n == active else 'span'}>{n}</{'b' if n == active else 'span'}>" for n in names) + "</div>"


SCREENS = {
    "1-sync-spinner": f"""
<div class="title">{T("Your pantry")}</div>
<div class="row"><span class="spin"></span>{T("Syncing your pantry…")}</div>
<div class="section">{T("Expiring soon")}</div><div class="ghost"></div><div class="ghost"></div>
<div class="section">{T("Everything else")}</div><div class="ghost"></div><div class="ghost"></div><div class="ghost"></div>
{tabs("Pantry")}""",
    "2-share-list": f"""
<div class="title">{T("Shopping list")}</div>
<div class="row input">{T("Add an item")}</div>
<div class="row item">{T("Oat milk")}<span class="muted">1 carton</span></div>
<div class="row item">{T("Rye bread")}<span class="muted">1 loaf</span></div>
<div class="row item"><span>Apples</span><span class="muted">6</span></div>
{tabs("List")}""",
    "3-old-scan-error": f"""
<div class="title">{T("Scan a product")}</div>
<div class="camera"><div class="code"></div><div class="frame"></div></div>
<div class="banner">{T("Couldn't read this barcode")}</div>
<div class="button">{T("Tap to try again")}</div>
{tabs("Scan")}""",
}


def page(body):
    return (f"<!doctype html><meta charset=utf-8><style>{CSS}</style>"
            f'<div class="status"><span>9:41</span><span>●●● ▮</span></div>'
            f'<div class="tag">Fictional app · demo</div>{body}')


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        pg = browser.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=SCALE)
        for case, body in SCREENS.items():
            out = HERE / "cases" / case
            pg.set_content(page(body))
            pg.wait_for_timeout(200)
            pg.screenshot(path=str(out / "screenshot.png"))
            boxes = pg.evaluate("""() => [...document.querySelectorAll('[data-text]')].map(e => {
                const r = e.getBoundingClientRect(); return {text: e.dataset.text, x: r.x, y: r.y, w: r.width, h: r.height}; })""")
            boxes = [{"text": b["text"], **{k: round(b[k] * SCALE) for k in ("x", "y", "w", "h")}} for b in boxes]
            (out / "boxes.json").write_text(json.dumps(boxes, indent=2, ensure_ascii=False) + "\n")
            print(f"  {case}: {len(boxes)} boxes")
        browser.close()


if __name__ == "__main__":
    main()
