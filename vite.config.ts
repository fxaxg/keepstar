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
