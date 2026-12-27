"""Verify account switching with the original GearLoop UI and an isolated demo DB."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "isolated" / "python-browser"))
from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:14310"
OUT = Path(__file__).resolve().parent
TITLE = "NHAP RIENG CUA MAI - CAMERA CHUA DANG"
KEY = "gearloop:draft:item:create:v1"


def login(page, email):
    page.goto(BASE + "/login")
    page.get_by_label("Email", exact=True).fill(email)
    page.get_by_label("Mật khẩu", exact=True).fill("demo123")
    page.get_by_role("button", name="Đăng nhập", exact=True).click()
    expect(page).to_have_url(BASE + "/", timeout=20000)
    session = page.request.get(BASE + "/api/auth/session").json()
    assert session["user"]["email"] == email, session
    return email


def logout(page):
    page.get_by_role("button", name="Tài khoản", exact=True).click()
    page.get_by_role("menuitem", name="Đăng xuất", exact=True).click()
    expect(page).to_have_url(BASE + "/", timeout=15000)
    expect(page.locator('a[href="/login"]').first).to_be_visible()


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
        headless=True,
    )
    context = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = context.new_page()
    page.on("dialog", lambda dialog: dialog.accept())
    results = {"baseline": "10b10953cf2f193c4d92668db5169b8c2474263c"}
    results["first_account"] = login(page, "mai@gearloop.local")
    page.goto(BASE + "/items/new")
    page.get_by_label("Tiêu đề thiết bị", exact=True).fill(TITLE)
    page.wait_for_function(
        "(key) => JSON.parse(localStorage.getItem(key) || '{}').data?.title === "
        + json.dumps(TITLE),
        arg=KEY,
    )
    results["saved_title"] = TITLE
    logout(page)
    results["second_account"] = login(page, "lan@gearloop.local")
    page.goto(BASE + "/items/new")
    expect(page.get_by_role("button", name="Khôi phục nháp", exact=True)).to_be_visible()
    page.get_by_role("button", name="Khôi phục nháp", exact=True).click()
    expect(page.get_by_label("Tiêu đề thiết bị", exact=True)).to_have_value(TITLE)
    page.screenshot(path=str(OUT / "draft-account-lan-sees-mai.png"), full_page=True)
    results["second_account_restored_title"] = page.get_by_label(
        "Tiêu đề thiết bị", exact=True
    ).input_value()
    # Reopen to use the normal discard action of the second account.
    page.reload()
    page.get_by_role("button", name="Bỏ nháp", exact=True).click()
    results["second_account_deleted_shared_draft"] = page.evaluate(
        "(key) => localStorage.getItem(key) === null", KEY
    )
    assert results["second_account_deleted_shared_draft"]
    logout(page)
    login(page, "mai@gearloop.local")
    page.goto(BASE + "/items/new")
    expect(page.get_by_role("button", name="Khôi phục nháp", exact=True)).to_have_count(0)
    expect(page.get_by_label("Tiêu đề thiết bị", exact=True)).to_have_value("")
    results["first_account_draft_lost_after_second_account_discard"] = True
    results["result"] = "REPRODUCED"
    (OUT / "draft-account-result.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(results, ensure_ascii=False, indent=2))
    context.close()
    browser.close()
