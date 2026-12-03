import { NextRequest, NextResponse } from "next/server";
import { getSuapToken } from "@/lib/session";

function parseIra(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") {
    const num = parseFloat(raw.replace(",", "."));
    return Number.isNaN(num) ? 0 : num;
  }
  return 0;
}

async function fetchSuapProfile(token: string) {
  const res = await fetch("https://suap.ifrn.edu.br/api/v2/minhas-informacoes/meus-dados/", {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const d = await res.json();
  const fotoRaw = d.url_foto_150x200 || d.url_foto_75x100 || "";
  const fotoUrl = fotoRaw.startsWith("http")
    ? fotoRaw
    : fotoRaw
    ? `https://suap.ifrn.edu.br${fotoRaw}`
    : "";

  return {
    matricula: String(d.matricula || d.vinculo?.matricula || ""),
    nome: String(d.nome_usual || d.nome || "Estudante IFRN"),
    foto_url: fotoUrl,
    campus: String(d.vinculo?.campus || d.campus || "IFRN"),
    curso: String(d.vinculo?.curso || d.curso || "Curso não informado"),
    ira: parseIra(d.vinculo?.ira ?? d.ira),
  };
}

export async function GET(req: NextRequest) {
  const token = getSuapToken();
  if (!token) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }

  const profile = await fetchSuapProfile(token);
  if (!profile) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }

  const { searchParams } = new URL(req.url);
  let ano = searchParams.get("ano");
  let periodo = searchParams.get("periodo");

  const periodosRes = await fetch(
    "https://suap.ifrn.edu.br/api/v2/minhas-informacoes/meus-periodos-letivos/",
    { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }
  );
  const periodos = periodosRes.ok ? await periodosRes.json() : [];

  if ((!ano || !periodo) && Array.isArray(periodos) && periodos.length > 0) {
    const ultimo = periodos[periodos.length - 1];
    ano = String(ultimo.ano_letivo);
    periodo = String(ultimo.periodo_letivo);
  }

  let boletim = [];
  if (ano && periodo) {
    const bolRes = await fetch(
      `https://suap.ifrn.edu.br/api/v2/minhas-informacoes/boletim/${ano}/${periodo}/`,
      { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }
    );
    if (bolRes.ok) boletim = await bolRes.json();
  }

  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const checkRes = await fetch(
    `${sbUrl}/rest/v1/ranking_ira?matricula=eq.${encodeURIComponent(profile.matricula)}&select=matricula`,
    { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }, cache: "no-store" }
  );
  const existing = checkRes.ok ? await checkRes.json() : [];
  const noRanking = Array.isArray(existing) && existing.length > 0;

  if (noRanking && profile.ira > 0) {
    await fetch(`${sbUrl}/rest/v1/ranking_ira?matricula=eq.${encodeURIComponent(profile.matricula)}`, {
      method: "PATCH",
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        nome: profile.nome,
        foto_url: profile.foto_url,
        campus: profile.campus,
        curso: profile.curso,
        ira: profile.ira,
        atualizado_em: new Date().toISOString(),
      }),
    });
  }

  return NextResponse.json({
    authenticated: true,
    profile,
    periodos,
    anoAtual: ano,
    periodoAtual: periodo,
    boletim,
    noRanking,
  });
}

export async function POST(req: NextRequest) {
  const token = getSuapToken();
  if (!token) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const profile = await fetchSuapProfile(token);
  if (!profile) return NextResponse.json({ error: "Sessão SUAP expirada" }, { status: 401 });

  const { participar } = await req.json();
  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  if (participar) {
    if (profile.ira <= 0) {
      return NextResponse.json({ error: "Seu IRA ainda não foi calculado no SUAP." }, { status: 400 });
    }
    await fetch(`${sbUrl}/rest/v1/ranking_ira`, {
      method: "POST",
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify({
        matricula: profile.matricula,
        nome: profile.nome,
        foto_url: profile.foto_url,
        campus: profile.campus,
        curso: profile.curso,
        ira: profile.ira,
        atualizado_em: new Date().toISOString(),
      }),
    });
    return NextResponse.json({ ok: true, noRanking: true });
  } else {
    await fetch(
      `${sbUrl}/rest/v1/ranking_ira?matricula=eq.${encodeURIComponent(profile.matricula)}`,
      {
        method: "DELETE",
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
      }
    );
    return NextResponse.json({ ok: true, noRanking: false });
  }
}
