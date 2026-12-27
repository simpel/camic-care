-- Race-safe initial-credit-grant claim: nullable, stamped exactly once by
-- whichever grant-aware sync call wins an atomic conditional update. See the
-- doc comment on Subscription.initialGrantAt in schema.prisma.
ALTER TABLE "subscription" ADD COLUMN "initialGrantAt" TIMESTAMP(3);
