import crypto from "crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

export const COOKIE_NAME = "outroifcalc_session";

function getSecret() {
  return process.env.SESSION_SECRET || "chave-padrao-trocar-na-vercel-12345";
}

export function getSiteUrl(req: NextRequest): string {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (envUrl) return envUrl;
  const proto = req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (host) return `${proto}://${host}`;
  return req.nextUrl.origin;
}

export function signSuapToken(token: string): string {
  const sig = crypto.createHmac("sha256", getSecret()).update(token).digest("hex");
  return `${token}.${sig}`;
}

export function getCookieOptions(isSecure = process.env.NODE_ENV === "production") {
  return {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 6, // 6 horas
  };
}

export function setSuapToken(token: string) {
  cookies().set(COOKIE_NAME, signSuapToken(token), getCookieOptions());
}

export function getSuapToken(): string | null {
  const raw = cookies().get(COOKIE_NAME)?.value;
  if (!raw) return null;
  const lastDot = raw.lastIndexOf(".");
  if (lastDot === -1) return null;
  const token = raw.slice(0, lastDot);
  const sig = raw.slice(lastDot + 1);
  const expected = crypto.createHmac("sha256", getSecret()).update(token).digest("hex");
  if (sig !== expected) return null;
  return token;
}

export function clearSuapToken() {
  cookies().delete(COOKIE_NAME);
}
