import crypto from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "outroifcalc_session";

function getSecret() {
  return process.env.SESSION_SECRET || "chave-padrao-trocar-na-vercel-12345";
}

export function setSuapToken(token: string) {
  const sig = crypto.createHmac("sha256", getSecret()).update(token).digest("hex");
  const value = `${token}.${sig}`;
  cookies().set(COOKIE_NAME, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 6, // 6 horas
  });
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