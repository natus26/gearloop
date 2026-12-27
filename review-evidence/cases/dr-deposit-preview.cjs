// Execute from /app with node --require tsx/cjs. Each scenario rolls back.
const assert = require("node:assert/strict");
const { prisma } = require(process.cwd() + "/src/server/db/client.ts");
const { getPublicItemDetail } = require(process.cwd() + "/src/server/services/public-item-service.ts");
const { createBookingRequest } = require(process.cwd() + "/src/server/services/booking.service.ts");
const { resolveBookingPricing } = require(process.cwd() + "/src/lib/validation/booking.ts");
const { DEPOSIT_MAX_PERCENT } = require(process.cwd() + "/src/lib/validation/item.ts");

async function scenario(cap) {
  const rollback = new Error("rollback review fixture");
  let result;
  try {
    await prisma.$transaction(async tx => {
      await tx.policySetting.update({ where: { key: "deposit_cap_percent" }, data: { value: String(cap) } });
      const item = await getPublicItemDetail(1, tx);
      const day = item.availabilityWindows[0].from;
      const renter = await tx.user.findFirstOrThrow({ where: { role: "RENTER", isActive: true } });
      const preview = resolveBookingPricing({ days: 1, rateTiers: item.rateTiers,
        replacementValueVnd: item.replacementValueVnd, depositPolicyPercent: item.deposit.percent,
        depositCapPercent: DEPOSIT_MAX_PERCENT });
      // Run the service's transaction callback in this enclosing serializable transaction.
      const db = new Proxy(tx, { get(target, key) {
        return key === "$transaction" ? work => work(tx) : target[key];
      } });
      const booking = await createBookingRequest(renter, { itemId: 1, startDate: day, endDate: day,
        pickupPointId: item.pickupPoints[0].id }, { db, requirePickupPoint: true });
      const entry = await tx.depositLedger.findFirstOrThrow({ where: { bookingId: booking.id, type: "DEPOSIT_HELD" } });
      result = { cap, item: item.title, day, replacement: item.replacementValueVnd, listedPercent: item.deposit.percent,
        listed: item.deposit.amountVnd, preview: preview.depositVnd, confirmed: booking.depositVnd, held: entry.amountVnd };
      assert.equal(result.held, result.confirmed);
      assert.equal(result.preview === result.held, cap >= item.deposit.percent);
      throw rollback;
    }, { isolationLevel: "Serializable" });
  } catch (error) { if (error !== rollback) throw error; }
  return result;
}

(async () => console.log(JSON.stringify([await scenario(50), await scenario(20)], null, 2)))()
  .catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
