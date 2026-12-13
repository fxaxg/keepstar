export const config = { runtime: "edge" };

export default function handler(request) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return new Response("Missing GITHUB_CLIENT_ID environment variable", { status: 500 });
  }
  const origin = new URL(request.url).origin;
  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", `${origin}/api/auth/callback`);
  authUrl.searchParams.set("scope", "public_repo read:user");
  return Response.redirect(authUrl.toString(), 302);
}
