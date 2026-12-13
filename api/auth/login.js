export const config = { runtime: "edge" };

export default function handler(request) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId || !process.env.GITHUB_CLIENT_SECRET) {
    return Response.redirect(new URL("/#auth_error=missing_oauth_config", request.url).href, 302);
  }
  const origin = new URL(request.url).origin;
  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", `${origin}/api/auth/callback`);
  authUrl.searchParams.set("scope", "public_repo read:user");
  return Response.redirect(authUrl.toString(), 302);
}
