import { adminApi } from "../../../../../lib/api.ts";

export async function GET() {
  const { entries } = await (await (await adminApi()).waitlist.everyone.$get()).json();
  const rows = entries.map(({ email, createdAt, invitedAt }) => [email, createdAt, invitedAt ?? ""].join(","));
  return new Response(["email,joined,invited", ...rows, ""].join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="waiting-list-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
