import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function localApiPlugin(env: Record<string, string>): Plugin {
  const tunnelHost = env.KEEPSTAR_TUNNEL_HOST;
  return {
    name: "xingliu-local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const urlObj = new URL(req.url || "/", "http://localhost:5173");
        const host = req.headers.host || "localhost:5173";
        const viaTunnel = (!!tunnelHost && host === tunnelHost) || /\.ts\.net$/i.test(host);

        if (urlObj.pathname === "/api/auth/login") {
          const clientId = env.GITHUB_CLIENT_ID || "";
          if (!clientId || !env.GITHUB_CLIENT_SECRET) {
            res.statusCode = 302;
            res.setHeader("Location", "/#auth_error=missing_oauth_config");
            res.end();
            return;
          }
          const origin = viaTunnel ? `https://${tunnelHost && host === tunnelHost ? tunnelHost : host}` : `http://${host}`;
          const redirectUri = `${origin}/api/auth/callback`;
          const authUrl = new URL("https://github.com/login/oauth/authorize");
          authUrl.searchParams.set("client_id", clientId);
          authUrl.searchParams.set("redirect_uri", redirectUri);
          authUrl.searchParams.set("scope", "public_repo read:user");
          res.statusCode = 302;
          res.setHeader("Location", authUrl.toString());
          res.end();
          return;
        }

        if (urlObj.pathname === "/api/auth/callback") {
          const code = urlObj.searchParams.get("code");
          const clientId = env.GITHUB_CLIENT_ID || "";
          const clientSecret = env.GITHUB_CLIENT_SECRET || "";
          if (!code || !clientId || !clientSecret) {
            res.statusCode = 302;
            res.setHeader("Location", "/#auth_error=missing_oauth_config");
            res.end();
            return;
          }
          try {
            const tokenResp = await fetch("https://github.com/login/oauth/access_token", {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                client_id: clientId,
                client_secret: clientSecret,
                code,
              }),
            });
            const data = (await tokenResp.json()) as { access_token?: string; error?: string };
            if (!data.access_token) {
              res.statusCode = 302;
              res.setHeader("Location", `/#auth_error=${encodeURIComponent(data.error || "token_exchange_failed")}`);
              res.end();
              return;
            }
            res.statusCode = 302;
            res.setHeader("Location", `/#token=${encodeURIComponent(data.access_token)}`);
            res.end();
          } catch {
            res.statusCode = 302;
            res.setHeader("Location", "/#auth_error=network_error");
            res.end();
          }
          return;
        }

        if (urlObj.pathname === "/api/ai/proxy" && req.method === "POST") {
          // The development proxy accepts user-supplied destinations on this machine or its configured tunnel.
          if (!viaTunnel && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host ?? "")) {
            res.statusCode = 403;
            res.end();
            return;
          }
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf-8")) as {
              url?: string;
              method?: string;
              headers?: Record<string, string>;
              body?: string;
              baseUrl?: string;
              apiKey?: string;
              payload?: unknown;
            };
            const endpoint = body.url || (body.baseUrl ? `${body.baseUrl.replace(/\/+$/, "")}/chat/completions` : "");
            if (!/^https?:\/\//i.test(endpoint)) {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Invalid upstream URL" }));
              return;
            }
            const headers: Record<string, string> = {};
            if (body.headers) {
              for (const [k, v] of Object.entries(body.headers)) {
                if (!/^(host|origin|referer|content-length)$/i.test(k)) headers[k] = v;
              }
            } else {
              headers["Content-Type"] = "application/json";
              if (body.apiKey) headers.Authorization = `Bearer ${body.apiKey}`;
            }
            const method = (body.method || "POST").toUpperCase();
            const upstream = await fetch(endpoint, {
              method,
              headers,
              body:
                method === "GET" || method === "HEAD"
                  ? undefined
                  : body.body ?? (body.payload !== undefined ? JSON.stringify(body.payload) : undefined),
            });
            const contentType = upstream.headers.get("content-type") || "application/json; charset=utf-8";
            res.statusCode = upstream.status;
            res.setHeader("Content-Type", contentType);
            if (upstream.ok && upstream.body && contentType.includes("text/event-stream")) {
              res.setHeader("Cache-Control", "no-cache, no-transform");
              res.flushHeaders?.();
              const reader = upstream.body.getReader();
              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                res.write(Buffer.from(value));
              }
              res.end();
            } else {
              res.end(await upstream.text());
            }
          } catch (e) {
            res.statusCode = 502;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: String(e) }));
          }
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    server: {
      allowedHosts: [
        ".ts.net",
        ".trycloudflare.com",
        ...(env.KEEPSTAR_TUNNEL_HOST ? [env.KEEPSTAR_TUNNEL_HOST] : []),
      ],
    },
    plugins: [react(), localApiPlugin(env)],
  };
});
