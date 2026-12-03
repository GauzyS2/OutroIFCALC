import { NextRequest, NextResponse } from "next/server";
import { setSuapToken } from "@/lib/session";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://outroifcalc.vercel.app";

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
  setSuapToken(data.access_token);

  return NextResponse.redirect(`${siteUrl}/?aba=boletim`);
}