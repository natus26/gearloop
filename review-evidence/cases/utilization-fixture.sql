INSERT INTO "Item" ("ownerId", "categoryId", title, "replacementValueVnd", "updatedAt")
SELECT u.id, c.id, 'DR11 Fixture ' || lpad(n::text, 2, '0'), 200000, current_timestamp
FROM "User" u
CROSS JOIN (SELECT id FROM "Category" ORDER BY id LIMIT 1) c
CROSS JOIN generate_series(1, 24) n
WHERE u.email = 'mai@gearloop.local'
  AND NOT EXISTS (
    SELECT 1 FROM "Item" i
    WHERE i."ownerId" = u.id AND i.title = 'DR11 Fixture ' || lpad(n::text, 2, '0')
  );
