import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, getCookieOptions, getSiteUrl, signSuapToken } from "@/lib/session";

function extractSuapError(rawText: string, status: number): string {
  try {
    const parsed = JSON.parse(rawText);
    const err = parsed.error_description || parsed.error || parsed.detail;
    if (err) return `${err} (HTTP ${status})`;
  } catch {
    // ignore non-JSON body
  }
  return `HTTP ${status} ao trocar código pelo token no SUAP`;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const oauthError = searchParams.get("error");
  const oauthErrorDesc = searchParams.get("error_description");
  const siteUrl = getSiteUrl(req);

  if (oauthError || !code) {
    const detalhe =
      oauthError === "unsupported_response_type"
        ? "A aplicação no SUAP precisa estar configurada com Grant Type 'Authorization code' e Client Type 'Confidential'."
        : oauthErrorDesc || oauthError || "Autorização não concedida pelo SUAP.";
    return NextResponse.redirect(
      `${siteUrl}/?aba=boletim&erro=suap_negado&detalhe=${encodeURIComponent(detalhe)}`
    );
  }

  const clientId = process.env.SUAP_CLIENT_ID?.trim();
  const clientSecret = process.env.SUAP_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      `${siteUrl}/?aba=boletim&erro=config_incompleta&detalhe=${encodeURIComponent(
        "Variáveis SUAP_CLIENT_ID e/ou SUAP_CLIENT_SECRET não configuradas na Vercel."
      )}`
    );
  }

  const redirectUri = `${siteUrl}/api/auth/callback`;
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
  });

  let tokenRes: Response;
  try {
    tokenRes = await fetch("https://suap.ifrn.edu.br/o/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });
  } catch {
    return NextResponse.redirect(
      `${siteUrl}/?aba=boletim&erro=token_invalido&detalhe=${encodeURIComponent(
        "Não foi possível conectar ao servidor de autenticação do SUAP."
      )}`
    );
  }

  if (!tokenRes.ok) {
    const rawErr = await tokenRes.text().catch(() => "");
    const detalhe = extractSuapError(rawErr, tokenRes.status);
    return NextResponse.redirect(
      `${siteUrl}/?aba=boletim&erro=token_invalido&detalhe=${encodeURIComponent(detalhe)}`
    );
  }

  const data = await tokenRes.json();
  const token = String(data.access_token || "");
  if (!token) {
    return NextResponse.redirect(
      `${siteUrl}/?aba=boletim&erro=token_invalido&detalhe=${encodeURIComponent(
        "O SUAP não retornou access_token."
      )}`
    );
  }

  const response = NextResponse.redirect(`${siteUrl}/?aba=boletim`);
  response.cookies.set(
    COOKIE_NAME,
    signSuapToken(token),
    getCookieOptions(siteUrl.startsWith("https://"))
  );

  return response;
}
