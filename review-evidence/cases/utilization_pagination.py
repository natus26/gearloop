import os
import json
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get("GEARLOOP_TEST_BASE_URL", "http://127.0.0.1:4300")
OUT = Path(__file__).resolve().parent
LABEL = sys.argv[1]
API = "/api/owner/analytics/utilization"


def action(page, button_name):
    with page.expect_response(lambda r: urlparse(r.url).path == API) as result:
        page.get_by_role("button", name=button_name, exact=True).click()
    response = result.value
    assert response.ok, response.status
    body = response.json()["data"]
    return {
        "query": parse_qs(urlparse(response.url).query),
        "status": response.status,
        "pagination": body["pagination"],
        "ids": [item["itemId"] for item in body["items"]],
    }


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    page = browser.new_page(base_url=BASE, viewport={"width": 1440, "height": 900})
    page.goto("/login")
    page.get_by_label("Email", exact=True).fill("mai@gearloop.local")
    page.get_by_label("Mật khẩu", exact=True).fill(os.environ["GEARLOOP_DEMO_PASSWORD"])
    page.get_by_role("button", name="Đăng nhập", exact=True).click()
    expect(page).to_have_url(f"{BASE}/", timeout=15000)
    page.goto("/my-items/utilization")
    page.wait_for_load_state("networkidle")
    first = action(page, "Áp dụng bộ lọc")
    assert first["pagination"]["limit"] == 20 and len(first["ids"]) == 20
    size = page.get_by_label("Số món mỗi trang")
    size.select_option("10")
    second = action(page, "Trang sau")
    expect(page.get_by_text(f"Trang 2 / {second['pagination']['totalPages']}", exact=False)).to_be_visible()
    page.screenshot(path=OUT / f"DR11-pagination-{LABEL}.png", full_page=True)
    record = {"first": first, "second_after_unapplied_edit": second,
              "duplicate_ids": sorted(set(first["ids"]) & set(second["ids"]))}
    path = OUT / f"pagination-{LABEL}.json"
    path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    assert second["query"]["limit"] == ["20"] and not record["duplicate_ids"], record
    previous = action(page, "Trang trước")
    assert previous["ids"] == first["ids"], previous
    applied = action(page, "Áp dụng bộ lọc")
    assert applied["query"]["limit"] == ["10"] and applied["ids"] == first["ids"][:10], applied
    next_applied = action(page, "Trang sau")
    assert next_applied["ids"] == first["ids"][10:20], next_applied
    record.update(previous=previous, applied=applied, next_applied=next_applied)
    path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    print("PASS: next, previous and explicit change of page size")
