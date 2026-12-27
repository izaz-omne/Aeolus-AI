"""Opens the website in a real browser and looks for broken pages. Runs on GitHub (browser.yml).

pip install playwright==1.56.0 && python scripts/browser_check.py https://aeolusai.vercel.app
"""

import sys

from playwright.sync_api import sync_playwright

PAGES = {
    "/": "Aeolus",
    "/docs": "Aeolus",
    "/grid/": "MW",
    "/dashboard": "Wind Power Dashboard",
}
SIZES = {"desktop": (1366, 768), "phone": (390, 844)}


def main(base: str) -> int:
    problems = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        for size, (width, height) in SIZES.items():
            for path, word in PAGES.items():
                page = browser.new_page(viewport={"width": width, "height": height})
                errors: list[str] = []
                page.on("pageerror", lambda e, errors=errors: errors.append(str(e)[:200]))
                try:
                    answer = page.goto(base + path, wait_until="domcontentloaded", timeout=60_000)
                    page.wait_for_function(
                        "w => document.title.includes(w) || document.body.innerText.includes(w)",
                        arg=word,
                        timeout=60_000,
                    )
                    page.wait_for_timeout(3000)
                    wide = page.evaluate("document.documentElement.scrollWidth - innerWidth")
                    if answer is None or answer.status != 200:
                        errors.append(f"status {answer and answer.status}")
                    if wide > 2:
                        errors.append(f"{wide} pixels wider than the screen")
                except Exception as exc:
                    errors.append(f"{type(exc).__name__}: {str(exc)[:200]}")
                print("ok " if not errors else "BAD", size, path, errors or "")
                problems += errors
                page.close()
        browser.close()
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1].rstrip("/")))
