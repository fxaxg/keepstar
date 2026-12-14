export const config = { runtime: "edge" };

export default async function handler(request) {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  try {
    const req = await request.json();
    const endpoint = req.url || (req.baseUrl ? `${String(req.baseUrl).replace(/\/+$/, "")}/chat/completions` : "");
    if (!/^https?:\/\//i.test(endpoint)) {
      return new Response(JSON.stringify({ error: "Invalid request" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    const headers = {};
    if (req.headers && typeof req.headers === "object") {
      for (const [k, v] of Object.entries(req.headers)) {
        if (!/^(host|origin|referer|content-length)$/i.test(k)) headers[k] = String(v);
      }
    } else {
      headers["Content-Type"] = "application/json";
      if (req.apiKey) headers.Authorization = `Bearer ${req.apiKey}`;
    }

    const method = (req.method || "POST").toUpperCase();
    const upstream = await fetch(endpoint, {
      method,
      headers,
      body:
        method === "GET" || method === "HEAD"
          ? undefined
          : req.body ?? (req.payload !== undefined ? JSON.stringify(req.payload) : undefined),
    });

    const contentType = upstream.headers.get("content-type") || "application/json; charset=utf-8";
    if (upstream.ok && (req.payload?.stream || contentType.includes("text/event-stream"))) {
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "no-cache, no-transform",
        },
      });
    }

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { "Content-Type": contentType },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }
}
