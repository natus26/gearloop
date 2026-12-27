// Run in a dedicated Node process in the baseline container from /app.
// The clock override is process-local. PostgreSQL and the live app keep real time.
const assert = require("node:assert/strict");
const { mock } = require("node:test");
const path = require("node:path");
const nativeDate = Date;
const date = new Date().toISOString().slice(0, 10);
const before = nativeDate.parse(date + "T23:59:59Z");
mock.timers.enable({ apis: ["Date"], now: before });
const { getPublicItemDetail } = require(path.resolve("src/server/services/public-item-service.ts"));
const { prisma } = require(path.resolve("src/server/db/client.ts"));

async function main() {
  const first = await getPublicItemDetail(1);
  assert.equal(first.availabilityWindows[0].from, date, "Requires a demo item FREE today");
  mock.timers.tick(2000);
  const tomorrow = new Date().toISOString().slice(0, 10);
  const second = await getPublicItemDetail(1);
  const expected = await prisma.calendarDay.findFirst({
    where: { itemId: 1, kind: "FREE", date: { gte: new nativeDate(tomorrow + "T00:00:00Z") } },
    orderBy: { date: "asc" },
  });
  assert.equal(expected.date.toISOString().slice(0, 10), tomorrow);
  assert.equal(second.availabilityWindows[0].from, date);
  console.log(JSON.stringify({ item: 1, before: new nativeDate(before), after: new Date(), firstFreeBefore: date, firstFreeAfter: second.availabilityWindows[0].from, expectedAfter: tomorrow }));
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => {
  mock.timers.reset();
  await prisma.$disconnect();
});
