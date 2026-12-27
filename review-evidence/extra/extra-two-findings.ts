import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { createBookingRequest, approveBookingRequest } from "./src/server/services/booking.service";
import { createOwnerItem } from "./src/server/services/item.service";
import { confirmBookingPickup, getBookingHandoverDetail } from "./src/server/services/condition-report.service";
import { saveConditionPhoto } from "./src/server/services/upload.service";
import { withApi } from "./src/server/api/withApi";

const db = new PrismaClient();
const results: Record<string, unknown> = {
  baseline: "10b10953cf2f193c4d92668db5169b8c2474263c",
  method: "Real services, real migrated PostgreSQL, API response adapter; no mocked repositories",
};
const owner = { id: 2, role: "OWNER" as const };
const renterA = { id: 4, role: "RENTER" as const };
const renterB = { id: 5, role: "RENTER" as const };
const start = "2030-07-01";

async function newItem(title: string, pricePerDayVnd: number) {
  const category = await db.category.findFirstOrThrow();
  const point = await db.pickupPoint.findFirstOrThrow({ where: { status: "ACTIVE" } });
  const item = await createOwnerItem(owner, {
    title, description: "Thiết bị kiểm chứng trên cơ sở dữ liệu demo riêng",
    condition: "Hoạt động tốt", categoryId: category.id,
    replacementValueVnd: 10_000_000, pricePerDayVnd,
    depositPercent: 30, photoUrls: ["https://example.test/demo.png"],
    availabilityRanges: [{ startDate: start, endDate: "2030-08-31" }],
    pickupPointIds: [point.id],
  }, { db });
  return { itemId: item.id, pickupPointId: point.id, category };
}

async function pickup(actor: typeof renterA, bookingId: number, when: string) {
  const now = new Date(when);
  const detail = await getBookingHandoverDetail(owner, bookingId, { db });
  const otcCode = detail.handoverOtc.pickup.counterpartyCode;
  assert(otcCode);
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG1cAAAAASUVORK5CYII=",
    "base64",
  );
  const photo = await saveConditionPhoto(actor, {
    bookingId, phase: "PICKUP", type: "image/png", size: bytes.length,
    bytes, capturedAt: now.toISOString(),
  }, { db, now, uploadDir: "/tmp/extra-review-photos" });
  const booking = await db.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: { item: { include: { category: { include: { checklistItems: true } } } } },
  });
  const entries = booking.item.category.checklistItems.map((check, i) => ({
    checklistItemId: check.id, state: "OK",
    ...(i === 0 ? { photoUrl: photo.url } : {}),
  }));
  assert(entries.length > 0);
  return confirmBookingPickup(actor, bookingId, {
    otcCode, capturedAt: now.toISOString(), entries,
  }, { db, now });
}

async function main() {
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: owner.id } })).email, "mai@gearloop.local");
  const item = await newItem("REVIEW: Một máy - hai người đang giữ", 600_000);
  const a = await createBookingRequest(renterA, {
    itemId: item.itemId, pickupPointId: item.pickupPointId,
    startDate: "2030-07-01", endDate: "2030-07-02",
  }, { db });
  const b = await createBookingRequest(renterB, {
    itemId: item.itemId, pickupPointId: item.pickupPointId,
    startDate: "2030-07-03", endDate: "2030-07-04",
  }, { db });
  await approveBookingRequest(owner, a.id, { db });
  await approveBookingRequest(owner, b.id, { db });
  await pickup(renterA, a.id, "2030-07-01T09:00:00Z");
  // A is overdue. No RETURN report has ever been submitted for A.
  const before = await db.booking.findUniqueOrThrow({ where: { id: a.id } });
  assert.equal(before.status, "PICKED_UP");
  await pickup(renterB, b.id, "2030-07-03T09:00:00Z");
  const active = await db.booking.findMany({
    where: { itemId: item.itemId, status: "PICKED_UP" },
    select: { id: true, renterId: true, status: true },
  });
  assert.equal(active.length, 2);
  assert.equal(await db.conditionReport.count({ where: { bookingId: a.id, phase: "RETURN" } }), 0);
  results.custody = { itemId: item.itemId, firstBooking: a.id, secondBooking: b.id,
    firstReturnReportCount: 0, simultaneousPickedUp: active,
    expected: "Second pickup rejected until first custody is closed",
    result: "REPRODUCED",
  };

  const finance = await newItem("REVIEW: Kiểm tra giới hạn tổng tiền", 36_000_000);
  const countBefore = await db.booking.count({ where: { itemId: finance.itemId } });
  const request = {
    itemId: finance.itemId, pickupPointId: finance.pickupPointId,
    startDate: "2030-07-01", endDate: "2030-08-29",
  };
  let databaseError: { name?: string; code?: string } | undefined;
  const route = withApi(async () => {
    try {
      return await createBookingRequest(renterA, request, { db });
    } catch (error) {
      const failure = error as { name?: string; code?: string };
      databaseError = { name: failure.name, code: failure.code };
      throw error;
    }
  });
  const response = await route(new Request("http://localhost/api/bookings", { method: "POST" }), { params: Promise.resolve({}) });
  const payload = await response.json();
  assert.equal(response.status, 500);
  assert.equal(payload.code, "ERR-SYS-001");
  const countAfter = await db.booking.count({ where: { itemId: finance.itemId } });
  assert.equal(countBefore, countAfter);
  assert.equal(await db.calendarDay.count({ where: { itemId: finance.itemId, kind: "BOOKED" } }), 0);
  const control = await createBookingRequest(renterA, { ...request, endDate: "2030-08-28" }, { db });
  assert.equal(control.totalVnd, 2_124_000_000);
  results.totalOverflow = { itemId: finance.itemId, pricePerDayVnd: 36_000_000, days: 60,
    totalVnd: 2_160_000_000, postgresIntMaximum: 2_147_483_647,
    responseStatus: response.status, payload, bookingCountBefore: countBefore,
    bookingCountAfter: countAfter, rollbackVerified: true,
    databaseError,
    fiftyNineDayControlTotal: control.totalVnd,
    expected: "Reject out-of-range total with validation error",
    result: "REPRODUCED",
  };
  writeFileSync("/evidence/extra-two-results.json", JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(async () => {
    await db.$disconnect();
    // Modules may use the shared Prisma instance for account lookup.
    const { prisma } = await import("./src/server/db/client");
    await prisma.$disconnect();
  });
