import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  const res = await fetch(
    `${sbUrl}/rest/v1/ranking_ira?select=nome,foto_url,campus,curso,ira,atualizado_em&order=ira.desc&limit=500`,
    {
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    return NextResponse.json([], { status: 200 });
  }

  const lista = await res.json();
  return NextResponse.json(lista);
}
