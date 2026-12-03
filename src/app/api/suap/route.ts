import { NextRequest, NextResponse } from "next/server";
import { getSuapToken } from "@/lib/session";

const SUAP_BASE = "https://suap.ifrn.edu.br";

function parseIra(raw: unknown): number {
  if (typeof raw === "number") return Number.isNaN(raw) ? 0 : raw;
  if (typeof raw === "string") {
    const num = parseFloat(raw.replace(",", "."));
    return Number.isNaN(num) ? 0 : num;
  }
  return 0;
}

function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key || !url.startsWith("http")) return null;
  return { url, key };
}

function resolveSuapUrl(urlOrPath: string): string {
  if (urlOrPath.startsWith("http://") || urlOrPath.startsWith("https://")) {
    return urlOrPath;
  }
  return `${SUAP_BASE}${urlOrPath.startsWith("/") ? "" : "/"}${urlOrPath}`;
}

async function fetchAllPages<T>(initialUrl: string, token: string): Promise<T[]> {
  const items: T[] = [];
  let nextUrl: string | null = initialUrl;
  let pages = 0;

  while (nextUrl && pages < 5) {
    const res = await fetch(nextUrl, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) break;
    const data = await res.json();
    if (Array.isArray(data)) {
      items.push(...(data as T[]));
      break;
    }
    if (Array.isArray(data?.results)) {
      items.push(...(data.results as T[]));
    }
    nextUrl = typeof data?.next === "string" && data.next ? resolveSuapUrl(data.next) : null;
    pages += 1;
  }

  return items;
}

interface SuapProfileResult {
  profile: {
    matricula: string;
    nome: string;
    foto_url: string;
    campus: string;
    curso: string;
    ira: number;
  } | null;
  status: number;
}

async function fetchSuapProfile(token: string): Promise<SuapProfileResult> {
  const [euRes, alunoRes] = await Promise.all([
    fetch(`${SUAP_BASE}/api/rh/eu/`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }),
    fetch(`${SUAP_BASE}/api/ensino/meus-dados-aluno/`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }).catch(() => null),
  ]);

  if (!euRes.ok) {
    return { profile: null, status: euRes.status };
  }

  const eu = await euRes.json();
  const aluno = alunoRes && alunoRes.ok ? await alunoRes.json().catch(() => null) : null;

  const fotoRaw = String(eu.foto || eu.url_foto_150x200 || eu.url_foto_75x100 || "");
  const fotoUrl = fotoRaw ? resolveSuapUrl(fotoRaw) : "";

  return {
    status: 200,
    profile: {
      matricula: String(eu.identificacao || eu.matricula || ""),
      nome: String(eu.nome_usual || eu.nome || "Estudante IFRN"),
      foto_url: fotoUrl,
      campus: String(eu.campus || "IFRN"),
      curso: String(aluno?.curso || "Curso não informado"),
      ira: parseIra(aluno?.ira),
    },
  };
}

export async function GET(req: NextRequest) {
  const token = getSuapToken();
  if (!token) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }

  const { profile, status } = await fetchSuapProfile(token);
  if (!profile) {
    const error =
      status === 401
        ? "Sessão SUAP expirada. Entre novamente."
        : `Erro ao consultar dados no SUAP (HTTP ${status}).`;
    return NextResponse.json({ authenticated: false, error }, { status: 200 });
  }

  const { searchParams } = new URL(req.url);
  let ano = searchParams.get("ano");
  let periodo = searchParams.get("periodo");

  const periodos = await fetchAllPages<{ ano_letivo: number; periodo_letivo: number }>(
    `${SUAP_BASE}/api/ensino/meus-periodos-letivos/`,
    token
  );

  periodos.sort(
    (a, b) => a.ano_letivo - b.ano_letivo || a.periodo_letivo - b.periodo_letivo
  );

  if ((!ano || !periodo) && periodos.length > 0) {
    const ultimo = periodos[periodos.length - 1];
    ano = String(ultimo.ano_letivo);
    periodo = String(ultimo.periodo_letivo);
  }

  let boletim: Record<string, unknown>[] = [];
  if (ano && periodo) {
    boletim = await fetchAllPages<Record<string, unknown>>(
      `${SUAP_BASE}/api/ensino/meu-boletim/${encodeURIComponent(ano)}/${encodeURIComponent(periodo)}/`,
      token
    );
  }

  let noRanking = false;
  const supabase = getSupabaseConfig();
  if (supabase && profile.matricula) {
    try {
      const checkRes = await fetch(
        `${supabase.url}/rest/v1/ranking_ira?matricula=eq.${encodeURIComponent(profile.matricula)}&select=matricula`,
        {
          headers: { apikey: supabase.key, Authorization: `Bearer ${supabase.key}` },
          cache: "no-store",
        }
      );
      const existing = checkRes.ok ? await checkRes.json() : [];
      noRanking = Array.isArray(existing) && existing.length > 0;

      if (noRanking && profile.ira > 0) {
        await fetch(
          `${supabase.url}/rest/v1/ranking_ira?matricula=eq.${encodeURIComponent(profile.matricula)}`,
          {
            method: "PATCH",
            headers: {
              apikey: supabase.key,
              Authorization: `Bearer ${supabase.key}`,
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
          }
        );
      }
    } catch {
      // Falha no Supabase não impede exibição do boletim do SUAP
    }
  }

  return NextResponse.json({
    authenticated: true,
    profile,
    periodos,
    anoAtual: ano,
    periodoAtual: periodo,
    boletim,
    noRanking,
    rankingDisponivel: Boolean(supabase),
  });
}

export async function POST(req: NextRequest) {
  const token = getSuapToken();
  if (!token) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const supabase = getSupabaseConfig();
  if (!supabase) {
    return NextResponse.json(
      { error: "Ranking indisponível: Supabase não configurado no servidor." },
      { status: 503 }
    );
  }

  const { profile } = await fetchSuapProfile(token);
  if (!profile) return NextResponse.json({ error: "Sessão SUAP expirada" }, { status: 401 });

  const { participar } = await req.json();

  if (participar) {
    if (profile.ira <= 0) {
      return NextResponse.json(
        { error: "Seu IRA ainda não foi calculado no SUAP." },
        { status: 400 }
      );
    }
    const res = await fetch(`${supabase.url}/rest/v1/ranking_ira`, {
      method: "POST",
      headers: {
        apikey: supabase.key,
        Authorization: `Bearer ${supabase.key}`,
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
    if (!res.ok) {
      return NextResponse.json({ error: "Erro ao salvar no ranking." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, noRanking: true });
  } else {
    const res = await fetch(
      `${supabase.url}/rest/v1/ranking_ira?matricula=eq.${encodeURIComponent(profile.matricula)}`,
      {
        method: "DELETE",
        headers: { apikey: supabase.key, Authorization: `Bearer ${supabase.key}` },
      }
    );
    if (!res.ok) {
      return NextResponse.json({ error: "Erro ao remover do ranking." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, noRanking: false });
  }
}
