export const config = { runtime: "edge" };

export default async function handler(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!code || !clientId || !clientSecret) {
    return Response.redirect(`${url.origin}/#auth_error=missing_oauth_config`, 302);
  }

  try {
    const resp = await fetch("https://github.com/login/oauth/access_token", {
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
    const data = await resp.json();
    if (!data.access_token) {
      return Response.redirect(
        `${url.origin}/#auth_error=${encodeURIComponent(data.error || "token_exchange_failed")}`,
        302
      );
    }
    return Response.redirect(
      `${url.origin}/#token=${encodeURIComponent(data.access_token)}`,
      302
    );
  } catch {
    return Response.redirect(`${url.origin}/#auth_error=network_error`, 302);
  }
}
