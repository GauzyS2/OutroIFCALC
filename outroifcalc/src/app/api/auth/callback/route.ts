import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://outrooifcalc.vercel.app";

  if (!code) {
    return NextResponse.redirect(`${siteUrl}/?erro=suap_negado`);
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: `${siteUrl}/api/auth/callback`,
    client_id: process.env.SUAP_CLIENT_ID!,
    client_secret: process.env.SUAP_CLIENT_SECRET!,
  });

  const tokenRes = await fetch("https://suap.ifrn.edu.br/o/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(`${siteUrl}/?erro=token_invalido`);
  }

  const data = await tokenRes.json();
  const token = String(data.access_token || "");
  const secret = process.env.SESSION_SECRET || "chave-padrao-trocar-na-vercel-12345";
  const sig = crypto.createHmac("sha256", secret).update(token).digest("hex");

  const response = NextResponse.redirect(`${siteUrl}/?aba=boletim`);
  response.cookies.set("outroifcalc_session", `${token}.${sig}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 6,
  });

  return response;
}
