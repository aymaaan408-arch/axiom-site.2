const J = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const rid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (path.startsWith("/p/")) {
      let r = await env.ASSETS.fetch(new URL("/gate.html", url));
      if (r.status >= 300 && r.status < 400) r = await env.ASSETS.fetch(new URL(r.headers.get("location"), url));
      return r;
    }

    if (path.startsWith("/api/page/")) {
      const d = await env.PAGES.get("p:" + path.slice(10), "json");
      if (!d) return J({ error: "not found" }, 404);
      return J({ title: d.title, channels: d.channels, locked: !!d.code });
    }

    if (path === "/api/dl" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const d = await env.PAGES.get("p:" + b.id, "json");
      if (!d) return J({ error: "not found" }, 404);
      if (d.code && String(b.code || "").trim() !== d.code) return J({ error: "bad code" }, 403);
      return J({ url: d.apk });
    }

    if (path.startsWith("/api/admin/")) {
      if (!env.ADMIN_PASSWORD || req.headers.get("x-admin") !== env.ADMIN_PASSWORD) return J({ error: "unauthorized" }, 401);

      if (path === "/api/admin/create" && req.method === "POST") {
        const b = await req.json();
        const id = rid();
        await env.PAGES.put(
          "p:" + id,
          JSON.stringify({ title: b.title, apk: b.apk, code: String(b.code || "").trim(), channels: b.channels, at: Date.now() })
        );
        return J({ id });
      }

      if (path === "/api/admin/list") {
        const l = await env.PAGES.list({ prefix: "p:" });
        const items = await Promise.all(
          l.keys.map(async (k) => {
            const d = await env.PAGES.get(k.name, "json");
            return { id: k.name.slice(2), title: d ? d.title : "" };
          })
        );
        return J({ items });
      }

      if (path === "/api/admin/delete" && req.method === "POST") {
        const b = await req.json();
        await env.PAGES.delete("p:" + b.id);
        return J({ ok: true });
      }
    }

    return new Response("not found", { status: 404 });
  },
};
