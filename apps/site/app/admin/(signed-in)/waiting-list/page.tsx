import type { Metadata } from "next";
import { adminApi } from "../../../../lib/api.ts";
import { WaitingList } from "./list.tsx";

export const metadata: Metadata = { title: "Waiting list" };

const SHOW = { all: "Everyone", waiting: "Waiting", invited: "Invited" };

export default async function WaitingListPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const search = String(params.search ?? "").slice(0, 254);
  const show = params.show === "waiting" || params.show === "invited" ? params.show : "all";
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);

  const answer = await (await adminApi()).waitlist.$get({ query: { search, show, page: String(page) } });
  if (!answer.ok) throw new Error(`The waiting list answered ${answer.status}`);
  const { entries, pages, total, invited, invite } = await answer.json();
  const to = (number: number) => `?${new URLSearchParams({ search, show, page: String(number) })}`;

  return (
    <>
      <h1>Waiting list</h1>
      <p>
        {total} in total, {total - invited} waiting and {invited} invited. <a href="/admin/waiting-list/export">Download as CSV</a>
      </p>
      {!invite && <p className="notice">You can invite people once INVITE_URL is set on the API, such as a TestFlight link.</p>}
      <form className="find">
        <input name="search" type="search" defaultValue={search} placeholder="Find an address" aria-label="Find an address" />
        <select name="show" defaultValue={show} aria-label="Show">
          {Object.entries(SHOW).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button>Find</button>
      </form>
      <WaitingList key={to(page)} entries={entries} invitation={invite} />
      {pages > 1 && (
        <nav aria-label="Pages">
          {page > 1 && <a href={to(page - 1)}>Previous</a>}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && <a href={to(page + 1)}>Next</a>}
        </nav>
      )}
    </>
  );
}
