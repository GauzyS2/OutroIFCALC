import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, getSiteUrl, setSuapToken } from "@/lib/session";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");
  const siteUrl = getSiteUrl(req);
  const redirectUri = `${siteUrl}/api/auth/callback`;

  if (action === "login") {
    const clientId = process.env.SUAP_CLIENT_ID?.trim();
    if (!clientId) {
      return NextResponse.redirect(
        `${siteUrl}/?aba=boletim&erro=config_incompleta&detalhe=${encodeURIComponent(
          "Variável SUAP_CLIENT_ID não configurada no servidor."
        )}`
      );
    }
    const scope = (process.env.SUAP_SCOPES || "identificacao").trim();
    const authUrl = `https://suap.ifrn.edu.br/o/authorize/?response_type=code&client_id=${encodeURIComponent(
      clientId
    )}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scope)}`;
    return NextResponse.redirect(authUrl);
  }

  if (action === "logout") {
    const response = NextResponse.redirect(`${siteUrl}/`);
    response.cookies.delete(COOKIE_NAME);
    return response;
  }

  return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const { code } = await req.json();
  const siteUrl = getSiteUrl(req);
  const redirectUri = `${siteUrl}/api/auth/callback`;
  const clientId = process.env.SUAP_CLIENT_ID?.trim();
  const clientSecret = process.env.SUAP_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: "Credenciais SUAP não configuradas" }, { status: 500 });
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
  });

  const tokenRes = await fetch("https://suap.ifrn.edu.br/o/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    return NextResponse.json({ error: "Falha ao autenticar no SUAP" }, { status: 401 });
  }

  const tokenData = await tokenRes.json();
  setSuapToken(tokenData.access_token);
  return NextResponse.json({ ok: true });
}
