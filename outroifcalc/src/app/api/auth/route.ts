import { NextRequest, NextResponse } from "next/server";
import { setSuapToken } from "@/lib/session";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://outrooifcalc.vercel.app";
  const redirectUri = `${siteUrl}/api/auth/callback`;

  if (action === "login") {
    const clientId = process.env.SUAP_CLIENT_ID!;
    const scope = process.env.SUAP_SCOPES || "identificacao";
    const authUrl = `https://suap.ifrn.edu.br/o/authorize/?response_type=code&client_id=${encodeURIComponent(
      clientId
    )}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scope)}`;
    return NextResponse.redirect(authUrl);
  }

  if (action === "logout") {
    const response = NextResponse.redirect(siteUrl);
    response.cookies.delete("outroifcalc_session");
    return response;
  }

  return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const { code } = await req.json();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://outrooifcalc.vercel.app";
  const redirectUri = `${siteUrl}/api/auth/callback`;

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: process.env.SUAP_CLIENT_ID!,
    client_secret: process.env.SUAP_CLIENT_SECRET!,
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
