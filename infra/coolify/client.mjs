const TIMEOUT_MS = 30_000;

/** The five calls we need from Coolify's API. There is no delete on purpose. */
export function createClient({ url, token, appUuid, fetch = globalThis.fetch }) {
  const base = new URL(url);
  if (base.protocol !== "https:") throw new Error("COOLIFY_URL has to be https: the token is sent with every call.");
  const root = `${base.origin}/api/v1/applications/${encodeURIComponent(appUuid)}`;

  async function call(method, path, body) {
    const response = await fetch(root + path, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      // Only Coolify's own message and the names of rejected fields: a body can
      // echo secrets, and this ends up in a CI log.
      const fields = Object.keys(data?.errors ?? {}).join(", ");
      const detail = [data?.message, fields && `fields: ${fields}`].filter(Boolean).join(", ");
      throw new Error(`${method} ${path || "/"} failed with ${response.status}${detail ? ` (${detail})` : ""}`);
    }
    return data;
  }

  async function list(path) {
    const data = await call("GET", path);
    if (!Array.isArray(data)) throw new Error(`GET ${path} didn't return a list.`);
    return data;
  }

  return {
    async read() {
      const [app, tasks, env] = await Promise.all([call("GET", ""), list("/scheduled-tasks"), list("/envs")]);
      if (!app || typeof app !== "object" || !("uuid" in app)) throw new Error("Coolify didn't return an application.");
      return {
        app,
        tasks,
        // Values are dropped here, so nothing further on can print one.
        env: env.map(({ key, is_preview, is_buildtime, is_runtime }) => ({ key, is_preview, is_buildtime, is_runtime })),
      };
    },
    updateApp: (fields) => call("PATCH", "", fields),
    createTask: (task) => call("POST", "/scheduled-tasks", task),
    updateTask: (uuid, fields) => call("PATCH", `/scheduled-tasks/${encodeURIComponent(uuid)}`, fields),
  };
}
