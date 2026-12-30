import { API, forwarded } from "../../lib/api.ts";

/** The form works without JavaScript: the API saves the address and answers with the page to go to. */
export async function POST(request: Request) {
  const body = await request.text();
  if (body.length > 4096) return new Response(null, { status: 413 });
  const answer = await fetch(`${API()}/waitlist`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": request.headers.get("content-type") ?? "", ...forwarded(request.headers) },
    body,
  });
  const location = answer.headers.get("location");
  if (!location) throw new Error(`The waiting list answered ${answer.status}`);
  return new Response(null, { status: 303, headers: { location } });
}
