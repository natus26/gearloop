"""Run against a seeded local GearLoop review stack. Uses only demo accounts."""
import os
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

OUT = Path(__file__).resolve().parent
BASE = os.environ.get("GEARLOOP_TEST_BASE_URL", "http://127.0.0.1:4300")
today = datetime.now(timezone.utc).date()


def day(offset):
    return (today + timedelta(days=offset)).isoformat()


def api(page, path, method="GET", payload=None):
    response = page.request.fetch(BASE + path, method=method, data=payload)
    assert response.ok, (method, path, response.status, response.text()[:150])
    return response.json()["data"]


def login(browser, account):
    page = browser.new_page(base_url=BASE, viewport={"width": 1360, "height": 900})
    page.goto("/login")
    page.get_by_label("Email", exact=True).fill(account + "@gearloop.local")
    page.get_by_label("Mật khẩu", exact=True).fill(os.environ["GEARLOOP_DEMO_PASSWORD"])
    page.get_by_role("button", name="Đăng nhập", exact=True).click()
    expect(page).to_have_url(BASE + "/")
    return page


def record(key, **data):
    (OUT / (key + ".json")).write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    renter = login(browser, "an")
    owner = login(browser, "mai")
    watcher = login(browser, "linh")
    renter.goto("/items?q=Sony")
    title = "Máy ảnh Sony A7 III + lens 28-70mm"
    expect(renter.get_by_role("link", name=title, exact=True)).to_be_visible()
    renter.locator("input[name=from]").fill(day(401))
    renter.locator("input[name=to]").fill(day(400))
    renter.get_by_role("button", name="Tìm kiếm", exact=True).click()
    expect(renter.get_by_text("Chưa có tin nào phù hợp", exact=True)).to_be_visible()
    error = renter.locator("div[role=alert]").first.inner_text()
    assert error and renter.get_by_role("link", name=title, exact=True).count() == 0
    record("DR-search-state", previous=title, fromDate=day(401), toDate=day(400), error=error, after="0 tin")
    renter.screenshot(path=OUT / "DR-search-state.png")

    detail = api(renter, "/api/items/1")
    days = [day(i) for i in range(10, 45) if any(w["from"] <= day(i) <= w["to"] for w in detail["availabilityWindows"])]
    when = days[0]
    booking_input = dict(itemId=1, startDate=when, endDate=when, pickupPointId=detail["pickupPoints"][0]["id"])
    created = api(renter, "/api/bookings", "POST", booking_input)
    booking = "/api/bookings/" + str(created["id"])
    def matches():
        return api(watcher, f"/api/items/search?q=Sony&from={when}&to={when}")["total"]

    assert matches() == 0
    alert = api(watcher, "/api/saved-search-alerts", "POST", dict(query="Sony", categoryId=1, fromDate=when, toDate=when, consentAccepted=True))
    def notifications():
        data = api(watcher, "/api/notifications?limit=50")
        rows = data if isinstance(data, list) else data["items"]
        return {n["id"] for n in rows if n["code"] == "NTF-014"}

    before = notifications()
    api(owner, booking + "/approve", "POST", {})
    api(owner, booking + "/cancel", "POST", {"reason": "Kiểm thử trên dữ liệu demo"})
    assert matches() == 1
    after = notifications()
    assert before == after
    api(owner, "/api/items/1", "PATCH", {"title": detail["title"]})
    control = notifications() - after
    assert len(control) == 1, control
    record("DR-release-alert", date=when, booking=created["id"], alert=alert["id"], searchBefore=0, searchAfter=1, newAlertsAfterCancel=0, positiveControl=list(control))
    api(watcher, "/api/saved-search-alerts/" + str(alert["id"]), "DELETE")

    renter.goto("/bookings")
    history = renter.locator("#booking-" + str(created["id"]))
    message = history.get_by_text("tự áp dụng", exact=False).inner_text()
    history.screenshot(path=OUT / "DR-voucher-history.png")
    wallet = api(renter, "/api/vouchers")
    voucher = next(v for v in wallet if v["source"]["bookingId"] == created["id"])
    second = api(renter, "/api/bookings", "POST", booking_input)
    wallet = api(renter, "/api/vouchers")
    status = next(v["status"] for v in wallet if v["id"] == voucher["id"])
    assert status == "AVAILABLE" and second["voucherDiscountVnd"] == 0
    api(renter, "/api/bookings/" + str(second["id"]) + "/cancel", "POST", {})
    record("DR-voucher-history", sourceBooking=created["id"], nextBooking=second["id"], message=message, discountVnd=0, walletStatus=status)
    browser.close()
