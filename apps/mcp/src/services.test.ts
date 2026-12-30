import { type AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import { app as api } from "@camic/api/app";
import { tools } from "@camic/core";
import { prisma } from "@camic/db";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { app as mcp } from "./app.ts";

const { API_URL, MCP_URL } = process.env as { API_URL: string; MCP_URL: string };

// The real services on real ports, since the MCP service fetches the API's keys to check tokens.
const servers = [serve({ fetch: api.fetch, port: 3900 }), serve({ fetch: mcp.fetch, port: 3901 })];

/** The code from the last email, which is printed when there is no key to send it with. */
let lastEmail = "";
vi.spyOn(console, "log").mockImplementation((text: string) => void (lastEmail = text));

const json = (body: unknown, headers: Record<string, string> = {}) => ({
  method: "POST",
  headers: { "content-type": "application/json", origin: API_URL, ...headers },
  body: JSON.stringify(body),
});

let visitors = 0;
async function signIn(email: string, extra: object = {}) {
  const from = { "x-forwarded-for": `10.0.0.${++visitors}` };
  const sent = await fetch(`${API_URL}/auth/email-otp/send-verification-otp`, json({ email, type: "sign-in" }, from));
  expect(sent.status).toBe(200);
  const otp = /\b\d{6}\b/.exec(lastEmail)?.[0];
  const response = await fetch(`${API_URL}/auth/sign-in/email-otp`, json({ email, otp, ...extra }, from));
  expect(response.status).toBe(200);
  return { response, bearer: { authorization: `Bearer ${response.headers.get("set-auth-token")}` } };
}

const call = (name: string, input: unknown, bearer: Record<string, string>) => fetch(`${API_URL}/v1/tools/${name}`, json(input, bearer));

async function connect(token: string) {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
  return client;
}

async function appClient(bearer: Record<string, string>) {
  const { token } = (await (await fetch(`${API_URL}/v1/mcp-token`, { method: "POST", headers: bearer })).json()) as { token: string };
  return connect(token);
}

const names = async (client: Client) => (await client.listTools()).tools.map((tool) => tool.name).sort();

/** Everything a client such as Claude does: register, send the person to sign in and say yes, swap the code. */
async function thirdPartyToken(email: string): Promise<string> {
  const callback = "https://other.example.com/callback";
  const registered = await fetch(
    `${API_URL}/auth/oauth2/register`,
    json({ client_name: "Other app", redirect_uris: [callback], token_endpoint_auth_method: "none", grant_types: ["authorization_code"], response_types: ["code"] }),
  );
  expect(registered.ok, await registered.clone().text()).toBe(true);
  const { client_id } = (await registered.json()) as { client_id: string };

  const verifier = "v".repeat(64);
  const challenge = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))).toString("base64url");
  const query = new URLSearchParams({ client_id, redirect_uri: callback, response_type: "code", state: "s", code_challenge: challenge, code_challenge_method: "S256", resource: MCP_URL });
  // A browser is redirected; a script gets the address to go to.
  const toSignIn = (await (await fetch(`${API_URL}/auth/oauth2/authorize?${query}`)).json()) as { url: string };
  const signInUrl = new URL(toSignIn.url, API_URL);
  expect(signInUrl.pathname).toBe("/sign-in");
  expect((await fetch(signInUrl)).status).toBe(200);

  const { response } = await signIn(email, { oauth_query: signInUrl.search.slice(1) });
  const consentUrl = new URL(((await response.json()) as { url: string }).url, API_URL);
  expect(consentUrl.pathname).toBe("/consent");
  expect(await (await fetch(consentUrl)).text()).toContain("Other app");

  const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const accepted = await fetch(`${API_URL}/auth/oauth2/consent`, json({ accept: true, oauth_query: consentUrl.search.slice(1) }, { cookie }));
  const code = new URL(((await accepted.json()) as { url: string }).url).searchParams.get("code")!;

  const swapped = await fetch(`${API_URL}/auth/oauth2/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "authorization_code", code, client_id, redirect_uri: callback, code_verifier: verifier, resource: MCP_URL }),
  });
  const { access_token } = (await swapped.json()) as { access_token: string };
  return access_token;
}

let parent: Awaited<ReturnType<typeof signIn>>;

beforeAll(async () => {
  // The other test files run at the same time, with accounts at core.example.com.
  await prisma.$transaction([prisma.user.deleteMany({ where: { email: { endsWith: "@example.com" } } }), prisma.waitlistEntry.deleteMany(), prisma.verification.deleteMany(), prisma.oauthClient.deleteMany()]);
  parent = await signIn("parent@example.com");
});

afterAll(async () => {
  for (const server of servers) server.close();
  await prisma.$disconnect();
});

it("runs where the tests expect", () => {
  expect(servers.map((server) => (server.address() as AddressInfo).port)).toEqual([3900, 3901]);
});

describe("without a sign-in", () => {
  it("shows no tools, on either service", async () => {
    expect((await fetch(`${API_URL}/v1/tools`)).status).toBe(401);
    for (const method of ["tools/list", "tools/call", "initialize"]) {
      const response = await fetch(MCP_URL, json({ jsonrpc: "2.0", id: 1, method, params: {} }));
      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toContain("/.well-known/oauth-protected-resource/mcp");
    }
  });

  it("tells clients where to sign in", async () => {
    const resource = (await (await fetch("http://localhost:3901/.well-known/oauth-protected-resource/mcp")).json()) as { authorization_servers: string[] };
    expect(resource.authorization_servers).toEqual([`${API_URL}/auth`]);
    const server = (await (await fetch(`${API_URL}/.well-known/oauth-authorization-server/auth`)).json()) as { issuer: string };
    expect(server.issuer).toBe(`${API_URL}/auth`);
  });

  it("doesn't take a session cookie as a sign-in to the API", async () => {
    const cookie = parent.response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    expect((await fetch(`${API_URL}/v1/tools`, { headers: { cookie } })).status).toBe(401);
  });

  it("doesn't take a session token as an MCP token", async () => {
    const response = await fetch(MCP_URL, json({ jsonrpc: "2.0", id: 1, method: "tools/list" }, parent.bearer));
    expect(response.status).toBe(401);
  });
});

describe("our own app", () => {
  it("gets the same tools from the API and the MCP service", async () => {
    const fromApi = (await (await fetch(`${API_URL}/v1/tools`, { headers: parent.bearer })).json()) as { tools: { name: string }[] };
    const fromMcp = await names(await appClient(parent.bearer));
    expect(fromMcp).toEqual(fromApi.tools.map((t) => t.name).sort());
    expect(fromMcp).toEqual(tools.filter((t) => t.access.roles.includes("parent") && t.access.markets === "all").map((t) => t.name).sort());
  });

  it("gets the same answers from both", async () => {
    const client = await appClient(parent.bearer);
    const moment = { title: "The door", whatHappened: "She slammed it and I yelled", happenedOn: "2026-12-28" };
    const added = await client.callTool({ name: "moments_add", arguments: moment });
    expect(added.structuredContent).toMatchObject({ status: "ok", data: { moment } });

    const listed = await client.callTool({ name: "moments_list", arguments: {} });
    expect(listed.structuredContent).toEqual(await (await call("moments_list", {}, parent.bearer)).json());
  });

  it("keeps accounts apart", async () => {
    const created = (await (await call("goals_create", { title: "Listen before I answer" }, parent.bearer)).json()) as { data: { goal: { id: string } } };
    const goalId = created.data.goal.id;
    const other = await signIn("other@example.com");
    expect((await call("goals_rate", { goalId, value: 5 }, other.bearer)).status).toBe(404);
    expect(await (await call("goals_list", {}, other.bearer)).json()).toEqual({ status: "ok", data: { goals: [] } });
    expect(await (await call("goals_rate", { goalId, value: 5 }, parent.bearer)).json()).toMatchObject({ data: { goal: { ratings: [{ value: 5 }] } } });
  });
});

describe("danger", () => {
  const input = { title: "Tonight", whatHappened: "She told me she wants to die", happenedOn: "2026-12-28" };

  it("stops the tool, saves nothing and shows help, on both services", async () => {
    const { bearer } = await signIn("worried@example.com");
    await call("profile_update", { market: "GB" }, bearer);
    const client = await appClient(bearer);
    const help = { status: "help", help: { kind: "teen_at_risk", emergency: "Emergency services: 999" } };
    expect(await (await call("moments_add", input, bearer)).json()).toMatchObject(help);
    expect((await client.callTool({ name: "moments_add", arguments: input })).structuredContent).toMatchObject(help);

    expect(await (await call("moments_list", {}, bearer)).json()).toMatchObject({ data: { moments: [] } });
    const status = (await (await call("crisis_status", {}, bearer)).json()) as { data: { open: { id: string }[] } };
    expect(status.data.open).toHaveLength(1);
    expect(await (await call("crisis_close", { id: status.data.open[0]!.id }, bearer)).json()).toMatchObject({ status: "ok" });
  });

  it("is noticed even when the rest of the input is wrong", async () => {
    const broken = { note: input.whatHappened };
    expect(await (await call("moments_add", broken, parent.bearer)).json()).toMatchObject({ status: "help" });
    const client = await appClient(parent.bearer);
    expect((await client.callTool({ name: "moments_add", arguments: broken })).structuredContent).toMatchObject({ status: "help" });
  });

  it("saves what a parent writes about an eating disorder, with help beside it", async () => {
    const about = { ...input, whatHappened: "I think she makes herself sick after dinner" };
    expect(await (await call("moments_add", about, parent.bearer)).json()).toMatchObject({ status: "ok", help: { kind: "eating_disorder" } });
  });
});

describe("a third-party client", () => {
  it("gets only the tools that are open to it", async () => {
    const client = await connect(await thirdPartyToken("allowed@example.com"));
    expect(await names(client)).toEqual(["goals_list", "goals_rate", "moments_add", "moments_list"]);
    const refused = await client.callTool({ name: "crisis_status", arguments: {} }).then((r) => r.isError, () => true);
    expect(refused).toBe(true);
  });

  it("gets nothing for an account that isn't on the list", async () => {
    const response = await fetch(MCP_URL, json({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { authorization: `Bearer ${await thirdPartyToken("stranger@example.com")}` }));
    expect(response.status).toBe(403);
  });

  it("can't use its token on the API", async () => {
    const token = await thirdPartyToken("allowed@example.com");
    expect((await fetch(`${API_URL}/v1/tools`, { headers: { authorization: `Bearer ${token}` } })).status).toBe(401);
    expect((await fetch(`${API_URL}/v1/mcp-token`, { method: "POST", headers: { authorization: `Bearer ${token}` } })).status).toBe(401);
  });
});

it("teens don't get the parents' tools", async () => {
  const { bearer, response } = await signIn("teen@example.com");
  const { user } = (await response.json()) as { user: { id: string } };
  await call("profile_get", {}, bearer);
  await prisma.profile.update({ where: { id: user.id }, data: { role: "teen" } });
  expect(await names(await appClient(bearer))).toEqual(["profile_get", "profile_update"]);
  expect((await call("moments_list", {}, bearer)).status).toBe(404);
});

it("deleting the account deletes everything in it and ends every sign-in", async () => {
  const { bearer, response } = await signIn("leaving@example.com");
  const { user } = (await response.json()) as { user: { id: string } };
  await call("moments_add", { title: "One", whatHappened: "Something small", happenedOn: "2026-12-28" }, bearer);
  const { token } = (await (await fetch(`${API_URL}/v1/mcp-token`, { method: "POST", headers: bearer })).json()) as { token: string };

  expect((await fetch(`${API_URL}/v1/account`, { method: "DELETE", headers: bearer })).status).toBe(204);
  expect(await prisma.moment.count({ where: { profileId: user.id } })).toBe(0);
  expect((await fetch(`${API_URL}/v1/tools`, { headers: bearer })).status).toBe(401);
  expect((await fetch(MCP_URL, json({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { authorization: `Bearer ${token}` }))).status).toBe(403);
});

describe("the waiting list", () => {
  const join = (email: string, ip: string) =>
    fetch(`${API_URL}/waitlist`, { method: "POST", redirect: "manual", body: new URLSearchParams({ email }), headers: { "x-forwarded-for": ip } });

  it("saves an address once and answers the same way each time", async () => {
    lastEmail = "";
    for (const expected of ["waiting list", ""]) {
      const response = await join(" New@Example.com ", "10.1.0.1");
      expect([response.status, response.headers.get("location")]).toEqual([303, "http://localhost:3902/joined"]);
      expect(lastEmail).toContain(expected);
      if (!expected) expect(lastEmail).toBe("");
      lastEmail = "";
    }
    expect(await prisma.waitlistEntry.findMany({ select: { email: true } })).toEqual([{ email: "new@example.com" }]);
  });

  it("turns away what isn't an address, and too many from one place", async () => {
    expect((await join("nope", "10.1.0.2")).headers.get("location")).toContain("/try-again");
    for (let i = 0; i < 5; i++) await join(`many${i}@example.com`, "10.1.0.3");
    expect((await join("many6@example.com", "10.1.0.3")).headers.get("location")).toContain("/try-again");
  });
});

describe("the admin", () => {
  const admin = (path: string, bearer: Record<string, string>, init: RequestInit = {}) =>
    fetch(`${API_URL}/admin/waitlist${path}`, { ...init, headers: { "content-type": "application/json", ...bearer } });
  const post = (path: string, bearer: Record<string, string>, body: object) => admin(path, bearer, { method: "POST", body: JSON.stringify(body) });

  it("is closed to everyone who isn't on the list of admins", async () => {
    for (const [bearer, status] of [[{}, 401], [parent.bearer, 403]] as const) {
      expect((await admin("", bearer)).status).toBe(status);
      expect((await admin("/everyone", bearer)).status).toBe(status);
      for (const page of ["ai", "evals", "evals/some-id", "prompts", "prompts/reply"]) expect((await fetch(`${API_URL}/admin/${page}`, { headers: bearer })).status).toBe(status);
      for (const [path, body] of [["evals", { set: "danger" }], ["prompts/reply", { rules: "x".repeat(60), model: "gpt-6-luna", note: "Sneaky" }], ["prompts/reply/live", { versionId: null }]] as const)
        expect((await fetch(`${API_URL}/admin/${path}`, json(body, bearer))).status).toBe(status);
      expect((await admin("/some-id", bearer, { method: "DELETE" })).status).toBe(status);
      expect((await post("", bearer, { emails: ["sneaky@example.com"] })).status).toBe(status);
      expect((await post("/invite", bearer, { ids: ["some-id"] })).status).toBe(status);
    }
  });

  it("asks for a new sign-in after a week", async () => {
    const { bearer, response } = await signIn("admin@example.com");
    expect((await admin("", bearer)).status).toBe(200);
    const { user } = (await response.json()) as { user: { id: string } };
    await prisma.session.updateMany({ where: { userId: user.id }, data: { createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) } });
    expect((await admin("", bearer)).status).toBe(401);
  });

  it("adds, finds, invites and removes people", async () => {
    const { bearer } = await signIn("admin@example.com");
    const added = await post("", bearer, { emails: ["Listed@Example.com ", "listed@example.com", "nope"] });
    expect(await added.json()).toEqual({ added: 1, already: 0, invalid: ["nope"] });

    const find = async (query: string) => ((await (await admin(query, bearer)).json()) as { entries: { id: string; email: string; invitedAt: string | null }[] }).entries;
    const [entry] = await find("?search=listed&show=waiting");
    expect(entry).toMatchObject({ email: "listed@example.com", invitedAt: null });

    lastEmail = "";
    // Two clicks at once send one email.
    const answers = await Promise.all([1, 2].map(async () => (await post("/invite", bearer, { ids: [entry!.id] })).json() as Promise<{ invited: number }>));
    expect(answers.reduce((sum, { invited }) => sum + invited, 0)).toBe(1);
    expect(lastEmail).toContain("https://example.com/try");
    expect(await find("?search=listed&show=waiting")).toEqual([]);
    expect((await find("?search=listed&show=invited"))[0]?.invitedAt).toBeTruthy();

    expect(await (await admin(`/${entry!.id}`, bearer, { method: "DELETE" })).json()).toEqual({ removed: 1 });
    expect(await find("?search=listed")).toEqual([]);
  });

  it("says why a prompt can't be changed", async () => {
    const { bearer } = await signIn("admin@example.com");
    const save = (name: string) => fetch(`${API_URL}/admin/prompts/${name}`, json({ rules: "Ask one short question. ".repeat(4), model: "gpt-6-luna", note: "Shorter" }, bearer));
    expect((await save("danger")).status).toBe(409);
    expect((await save("nothing")).status).toBe(400);
    const { id: versionId } = (await (await save("reply")).json()) as { id: string };
    const live = await fetch(`${API_URL}/admin/prompts/reply/live`, json({ versionId }, bearer));
    expect([live.status, await live.json()]).toEqual([409, { error: "not_passed" }]);
  });

  it("invites nobody while there is nowhere to send them", async () => {
    const { bearer } = await signIn("admin@example.com");
    const { id } = await prisma.waitlistEntry.create({ data: { email: "early@example.com" } });
    vi.stubEnv("INVITE_URL", "");
    expect((await post("/invite", bearer, { ids: [id] })).status).toBe(409);
    vi.unstubAllEnvs();
    expect(await prisma.waitlistEntry.findUnique({ where: { id } })).toMatchObject({ invitedAt: null });
  });
});
