-- Remove anonymous/guest login.
--
-- 1. Delete every profile that is guest-only: the only `User` row on it has
--    `isAnonymous = true`. A profile with more than one user, or whose sole
--    user was never anonymous, is left untouched — a guest that already
--    converted shares its profile with a real, active user (the anonymous
--    user row is deliberately kept after conversion so its MCP OAuth token
--    keeps working; see apps/web/lib/auth.ts's former `onLinkAccount`), and
--    deleting that profile would delete a real person's data.
--    Every Profile-owned table (chatThreads, moodCheckins, billing, etc.) and
--    the `user` row itself are declared `onDelete: Cascade` against
--    `profile`, so this single delete cascades the whole guest's data away.
DELETE FROM "profile"
WHERE id IN (
  SELECT p.id
  FROM "profile" p
  JOIN "user" u ON u."profileId" = p.id
  GROUP BY p.id
  HAVING count(*) = 1 AND bool_and(u."isAnonymous" IS TRUE)
);

-- 2. Anonymous auth is gone entirely, so the column has no reader left.
ALTER TABLE "user" DROP COLUMN "isAnonymous";
