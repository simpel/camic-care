import { describe, expect, it, vi } from "vitest";

const prisma = {
  stripeWebhookEvent: { deleteMany: vi.fn(), count: vi.fn() },
};

vi.mock("@repo/db", () => ({ prisma }));

const { pruneWebhookEventLog } = await import("./meter");

describe("pruneWebhookEventLog", () => {
  it("deletes only completed rows past the retention window", async () => {
    prisma.stripeWebhookEvent.deleteMany.mockResolvedValue({ count: 7 });
    prisma.stripeWebhookEvent.count.mockResolvedValue(0);

    await expect(pruneWebhookEventLog()).resolves.toBe(7);

    expect(prisma.stripeWebhookEvent.deleteMany).toHaveBeenCalledWith({
      where: { completedAt: { not: null, lt: expect.any(Date) } },
    });
  });

  it("keeps claimed-but-incomplete rows, since they are the evidence of a failure", async () => {
    prisma.stripeWebhookEvent.deleteMany.mockResolvedValue({ count: 0 });
    prisma.stripeWebhookEvent.count.mockResolvedValue(3);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await pruneWebhookEventLog();

    expect(error).toHaveBeenCalledWith(expect.stringContaining("never completed"));
    error.mockRestore();
  });
});
