"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calculator,
  Trophy,
  GraduationCap,
  LogIn,
  LogOut,
  RotateCcw,
  Award,
  Search,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { calcularDisciplina, Regime } from "@/lib/ifrn-math";

function parseNota(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isNaN(raw) ? null : raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim().replace(",", ".");
    if (!trimmed || trimmed === "-") return null;
    const num = Number(trimmed);
    return Number.isNaN(num) ? null : num;
  }
  return null;
}

function formatarErroLogin(erro: string, detalhe: string | null): string {
  const sufixo = detalhe ? ` Detalhe: ${detalhe}` : "";
  if (erro === "suap_negado") return `Autenticação no SUAP não foi concluída.${sufixo}`;
  if (erro === "token_invalido") return `Falha ao validar o token com o SUAP.${sufixo}`;
  if (erro === "config_incompleta") return `Configuração do servidor incompleta.${sufixo}`;
  return `Erro ao conectar com o SUAP.${sufixo}`;
}

interface RankingItem {
  nome: string;
  foto_url: string;
  campus: string;
  curso: string;
  ira: number;
}

export default function HomePage() {
  const [aba, setAba] = useState<"calculadora" | "boletim" | "ranking">("calculadora");

  // Estado Calculadora
  const [regime, setRegime] = useState<Regime>("anual");
  const [notas, setNotas] = useState<string[]>(["", "", "", ""]);
  const [naf, setNaf] = useState<string>("");

  // Estado SUAP
  const [loadingSuap, setLoadingSuap] = useState(true);
  const [suapData, setSuapData] = useState<any>(null);
  const [suapErro, setSuapErro] = useState<string | null>(null);
  const [simuladorBoletim, setSimuladorBoletim] = useState<Record<string, (number | null)[]>>({});
  const [togglingRanking, setTogglingRanking] = useState(false);

  // Estado Ranking
  const [ranking, setRanking] = useState<RankingItem[]>([]);
  const [filtroCampus, setFiltroCampus] = useState("TODOS");
  const [buscaNome, setBuscaNome] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const abaUrl = params.get("aba");
    const erroUrl = params.get("erro");
    const detalheUrl = params.get("detalhe");

    if (abaUrl === "boletim" || abaUrl === "ranking") setAba(abaUrl);
    if (erroUrl) {
      setSuapErro(formatarErroLogin(erroUrl, detalheUrl));
      setAba("boletim");
    }

    carregarSuap();
    carregarRanking();
  }, []);

  async function carregarSuap(ano?: string, periodo?: string) {
    setLoadingSuap(true);
    try {
      const q = ano && periodo ? `?ano=${encodeURIComponent(ano)}&periodo=${encodeURIComponent(periodo)}` : "";
      const res = await fetch(`/api/suap${q}`);
      if (!res.ok) {
        setSuapErro(`Erro no servidor ao consultar SUAP (HTTP ${res.status}).`);
        return;
      }
      const data = await res.json();
      setSuapData(data);
      if (data?.error) {
        setSuapErro(data.error);
      }
      if (Array.isArray(data?.boletim)) {
        const mapa: Record<string, (number | null)[]> = {};
        data.boletim.forEach((d: any, idx: number) => {
          const chave = `${d.codigo_diario || idx}`;
          mapa[chave] = [
            parseNota(d.nota_etapa_1?.nota),
            parseNota(d.nota_etapa_2?.nota),
            parseNota(d.nota_etapa_3?.nota),
            parseNota(d.nota_etapa_4?.nota),
          ];
        });
        setSimuladorBoletim(mapa);
      }
    } catch {
      setSuapErro("Falha de rede ao consultar os dados do SUAP.");
    } finally {
      setLoadingSuap(false);
    }
  }

  async function carregarRanking() {
    const res = await fetch("/api/ranking");
    if (res.ok) setRanking(await res.json());
  }

  async function alternarParticipacaoRanking(participar: boolean) {
    setTogglingRanking(true);
    try {
      const res = await fetch("/api/suap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participar }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || "Erro ao atualizar ranking");
      } else {
        setSuapData((prev: any) => ({ ...prev, noRanking: json.noRanking }));
        await carregarRanking();
      }
    } finally {
      setTogglingRanking(false);
    }
  }

  // Cálculo da Calculadora Livre
  const resultadoCalc = useMemo(() => {
    const qtd = regime === "anual" ? 4 : 2;
    const nums = notas.slice(0, qtd).map((v) => (v.trim() === "" ? null : Number(v)));
    const nafNum = naf.trim() === "" ? null : Number(naf);
    return calcularDisciplina(regime, nums, nafNum, 100);
  }, [regime, notas, naf]);

  const campiDisponiveis = useMemo(() => {
    const set = new Set(ranking.map((r) => r.campus));
    return ["TODOS", ...Array.from(set).sort()];
  }, [ranking]);

  const rankingFiltrado = useMemo(() => {
    return ranking.filter((item) => {
      const bateCampus = filtroCampus === "TODOS" || item.campus === filtroCampus;
      const bateNome =
        buscaNome.trim() === "" ||
        item.nome.toLowerCase().includes(buscaNome.toLowerCase()) ||
        item.curso.toLowerCase().includes(buscaNome.toLowerCase());
      return bateCampus && bateNome;
    });
  }, [ranking, filtroCampus, buscaNome]);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Cabeçalho */}
      <header className="border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 font-black text-black">
              IF
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white">OutroIFCALC</span>
              <p className="text-xs text-zinc-400">Notas, SUAP e Ranking dos IRAs</p>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-xl bg-zinc-900 p-1">
            <button
              onClick={() => setAba("calculadora")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                aba === "calculadora" ? "bg-emerald-500 text-black" : "text-zinc-300 hover:text-white"
              }`}
            >
              <Calculator className="h-4 w-4" /> Calculadora
            </button>
            <button
              onClick={() => setAba("boletim")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                aba === "boletim" ? "bg-emerald-500 text-black" : "text-zinc-300 hover:text-white"
              }`}
            >
              <GraduationCap className="h-4 w-4" /> Meu Boletim
            </button>
            <button
              onClick={() => setAba("ranking")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                aba === "ranking" ? "bg-emerald-500 text-black" : "text-zinc-300 hover:text-white"
              }`}
            >
              <Trophy className="h-4 w-4" /> Ranking IRA
            </button>
          </nav>

          <div>
            {suapData?.authenticated ? (
              <a
                href="/api/auth?action=logout"
                className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                <LogOut className="h-3.5 w-3.5" /> Sair ({suapData.profile?.nome?.split(" ")[0]})
              </a>
            ) : (
              <a
                href="/api/auth?action=login"
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <LogIn className="h-3.5 w-3.5" /> Entrar com SUAP
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {suapErro && (
          <div className="mb-6 flex items-start justify-between gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{suapErro}</span>
            </div>
            <button
              onClick={() => setSuapErro(null)}
              className="text-xs font-semibold text-red-300 hover:text-white"
            >
              Fechar
            </button>
          </div>
        )}

        {/* ABA 1: CALCULADORA */}
        {aba === "calculadora" && (
          <div className="mx-auto max-w-xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-white">Calculadora de Notas IFRN</h1>
                <p className="text-xs text-zinc-400">Escala de 0 a 100 • Regras oficiais da Organização Didática</p>
              </div>
              <button
                onClick={() => {
                  setNotas(["", "", "", ""]);
                  setNaf("");
                }}
                className="flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Limpar
              </button>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-zinc-950 p-1">
              <button
                onClick={() => setRegime("anual")}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  regime === "anual" ? "bg-emerald-500 text-black" : "text-zinc-400 hover:text-white"
                }`}
              >
                Anual (4 Bimestres)
              </button>
              <button
                onClick={() => setRegime("semestral")}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  regime === "semestral" ? "bg-emerald-500 text-black" : "text-zinc-400 hover:text-white"
                }`}
              >
                Semestral (2 Etapas)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {(regime === "anual" ? [0, 1, 2, 3] : [0, 1]).map((idx) => {
                const peso = regime === "anual" ? (idx < 2 ? 2 : 3) : idx === 0 ? 2 : 3;
                return (
                  <div key={idx}>
                    <label className="mb-1 block text-xs font-medium text-zinc-300">
                      {idx + 1}ª Etapa <span className="text-zinc-500">(Peso {peso})</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Ex: 75"
                      value={notas[idx]}
                      onChange={(e) => {
                        const copia = [...notas];
                        copia[idx] = e.target.value;
                        setNotas(copia);
                      }}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                );
              })}
            </div>

            {resultadoCalc.situacao === "Prova Final" && (
              <div className="mt-4">
                <label className="mb-1 block text-xs font-medium text-amber-300">
                  Simular Nota da Prova Final (NAF)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder={`Mínimo necessário: ${resultadoCalc.notaMinimaFinal ?? "-"}`}
                  value={naf}
                  onChange={(e) => setNaf(e.target.value)}
                  className="w-full rounded-xl border border-amber-500/50 bg-zinc-950 px-3.5 py-2.5 text-white outline-none focus:border-amber-400"
                />
              </div>
            )}

            {/* Resultado */}
            <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-400">Situação:</span>
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                    resultadoCalc.situacao === "Aprovado"
                      ? "bg-emerald-500/20 text-emerald-400"
                      : resultadoCalc.situacao === "Prova Final"
                      ? "bg-amber-500/20 text-amber-300"
                      : resultadoCalc.situacao === "Reprovado"
                      ? "bg-red-500/20 text-red-400"
                      : "bg-zinc-800 text-zinc-300"
                  }`}
                >
                  {resultadoCalc.situacao}
                </span>
              </div>

              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-sm text-zinc-400">Média atual / final:</span>
                <span className="text-2xl font-black text-white">
                  {resultadoCalc.mediaFinalComNaf ?? resultadoCalc.mediaParcial ?? "—"}
                </span>
              </div>

              {resultadoCalc.situacao === "Cursando" && (
                <p className="mt-3 border-t border-zinc-800 pt-3 text-xs text-zinc-300">
                  {resultadoCalc.impossivelDireto
                    ? "Mesmo tirando 100 nas etapas restantes, você irá para a Prova Final."
                    : resultadoCalc.notaNecessariaDireto !== null
                    ? `Você precisa de média ${resultadoCalc.notaNecessariaDireto} nas etapas restantes para passar direto.`
                    : "Preencha suas notas acima."}
                </p>
              )}

              {resultadoCalc.notaMinimaFinal !== null && (
                <p className="mt-3 border-t border-zinc-800 pt-3 text-xs text-amber-300">
                  Menor nota necessária na Prova Final (considerando todas as substituições):{" "}
                  <strong className="text-sm">{resultadoCalc.notaMinimaFinal}</strong>
                </p>
              )}
            </div>
          </div>
        )}

        {/* ABA 2: BOLETIM SUAP + OPT-IN RANKING */}
        {aba === "boletim" && (
          <div>
            {loadingSuap ? (
              <p className="text-center text-sm text-zinc-400">Carregando dados do SUAP...</p>
            ) : !suapData?.authenticated ? (
              <div className="mx-auto max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8 text-center">
                <GraduationCap className="mx-auto mb-3 h-10 w-10 text-emerald-400" />
                <h2 className="text-lg font-bold text-white">Conecte sua conta do SUAP</h2>
                <p className="mt-2 text-sm text-zinc-400">
                  Importe suas notas automaticamente, simule cenários sem alterar o sistema oficial e entre no Ranking
                  dos IRAs se quiser.
                </p>
                <a
                  href="/api/auth?action=login"
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-black hover:bg-emerald-400"
                >
                  <LogIn className="h-4 w-4" /> Continuar com SUAP
                </a>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Cartão do Aluno + Controle do Ranking */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-5">
                  <div className="flex items-center gap-4">
                    {suapData.profile.foto_url ? (
                      <img
                        src={suapData.profile.foto_url}
                        alt={suapData.profile.nome}
                        className="h-14 w-14 rounded-full border border-emerald-500/40 object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-800 font-bold text-emerald-400">
                        {suapData.profile.nome?.[0] || "E"}
                      </div>
                    )}
                    <div>
                      <h2 className="font-bold text-white">{suapData.profile.nome}</h2>
                      <p className="text-xs text-zinc-400">
                        {suapData.profile.campus} • {suapData.profile.curso}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-emerald-400">
                        IRA Oficial: {suapData.profile.ira.toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    {suapData.noRanking ? (
                      <button
                        disabled={togglingRanking}
                        onClick={() => alternarParticipacaoRanking(false)}
                        className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                      >
                        Sair do Ranking dos IRAs
                      </button>
                    ) : (
                      <button
                        disabled={togglingRanking}
                        onClick={() => alternarParticipacaoRanking(true)}
                        className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-black hover:bg-emerald-400"
                      >
                        <Award className="h-4 w-4" /> Entrar no Ranking dos IRAs
                      </button>
                    )}
                    <span className="text-[11px] text-zinc-500">
                      {suapData.noRanking
                        ? "Seu nome, foto, campus, curso e IRA estão visíveis no ranking."
                        : "Opcional: exibe seu nome e foto reais no pódio."}
                    </span>
                  </div>
                </div>

                {/* Seletor de Período Letivo */}
                {Array.isArray(suapData.periodos) && suapData.periodos.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-zinc-300">
                      Boletim ({suapData.anoAtual}.{suapData.periodoAtual})
                    </h3>
                    <select
                      value={`${suapData.anoAtual}/${suapData.periodoAtual}`}
                      onChange={(e) => {
                        const [ano, periodo] = e.target.value.split("/");
                        if (ano && periodo) carregarSuap(ano, periodo);
                      }}
                      className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white outline-none focus:border-emerald-500"
                    >
                      {[...suapData.periodos].reverse().map((p: any) => (
                        <option
                          key={`${p.ano_letivo}/${p.periodo_letivo}`}
                          value={`${p.ano_letivo}/${p.periodo_letivo}`}
                        >
                          {p.ano_letivo}.{p.periodo_letivo}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Tabela de Disciplinas com Simulador */}
                <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/60">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-800 bg-zinc-950 text-xs text-zinc-400">
                      <tr>
                        <th className="p-3.5">Disciplina</th>
                        <th className="p-3.5 text-center">Freq.</th>
                        <th className="p-3.5 text-center">N1</th>
                        <th className="p-3.5 text-center">N2</th>
                        <th className="p-3.5 text-center">N3</th>
                        <th className="p-3.5 text-center">N4</th>
                        <th className="p-3.5 text-right">Simulação / Meta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {(!suapData.boletim || suapData.boletim.length === 0) ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-xs text-zinc-400">
                            Nenhuma disciplina encontrada para o período letivo selecionado.
                          </td>
                        </tr>
                      ) : (
                      suapData.boletim.map((disc: any, idx: number) => {
                        const chave = `${disc.codigo_diario || idx}`;
                        const reg: Regime = disc.quantidade_avaliacoes === 2 ? "semestral" : "anual";
                        const vals = simuladorBoletim[chave] || [null, null, null, null];
                        const freq = Number(disc.percentual_carga_horaria_frequentada ?? 100);
                        const calc = calcularDisciplina(
                          reg,
                          reg === "anual" ? vals : vals.slice(0, 2),
                          parseNota(disc.nota_avaliacao_final?.nota),
                          freq
                        );

                        return (
                          <tr key={chave} className="hover:bg-zinc-900/90">
                            <td className="p-3.5 font-medium text-white">{disc.disciplina}</td>
                            <td className="p-3.5 text-center text-xs text-zinc-400">{freq.toFixed(0)}%</td>
                            {[0, 1, 2, 3].map((etapaIdx) => {
                              if (reg === "semestral" && etapaIdx >= 2) {
                                return (
                                  <td key={etapaIdx} className="p-2 text-center text-zinc-600">
                                    —
                                  </td>
                                );
                              }
                              return (
                                <td key={etapaIdx} className="p-2 text-center">
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={vals[etapaIdx] ?? ""}
                                    onChange={(e) => {
                                      const novo = [...vals];
                                      novo[etapaIdx] = e.target.value === "" ? null : Number(e.target.value);
                                      setSimuladorBoletim({ ...simuladorBoletim, [chave]: novo });
                                    }}
                                    className="w-14 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-center text-xs text-white focus:border-emerald-500"
                                  />
                                </td>
                              );
                            })}
                            <td className="p-3.5 text-right text-xs">
                              <span className="font-bold text-white">{calc.situacao}</span>
                              {calc.notaNecessariaDireto !== null && (
                                <p className="text-emerald-400">Precisa de {calc.notaNecessariaDireto}</p>
                              )}
                              {calc.notaMinimaFinal !== null && (
                                <p className="text-amber-300">Final mín: {calc.notaMinimaFinal}</p>
                              )}
                            </td>
                          </tr>
                        );
                      }))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ABA 3: RANKING DOS IRAS */}
        {aba === "ranking" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-white">Ranking Oficial dos IRAs — IFRN</h1>
                <p className="text-xs text-zinc-400">
                  Apenas estudantes autenticados pelo SUAP que optaram por participar.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                  <input
                    type="text"
                    placeholder="Buscar nome ou curso..."
                    value={buscaNome}
                    onChange={(e) => setBuscaNome(e.target.value)}
                    className="rounded-xl border border-zinc-700 bg-zinc-900 py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <select
                  value={filtroCampus}
                  onChange={(e) => setFiltroCampus(e.target.value)}
                  className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                >
                  {campiDisponiveis.map((c) => (
                    <option key={c} value={c}>
                      {c === "TODOS" ? "Todos os Campi" : c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {rankingFiltrado.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-10 text-center text-sm text-zinc-400">
                Nenhum estudante no ranking com esse filtro ainda. Entre com seu SUAP na aba &quot;Meu Boletim&quot; para
                inaugurar o pódio!
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-800 bg-zinc-950 text-xs text-zinc-400">
                    <tr>
                      <th className="p-3.5">#</th>
                      <th className="p-3.5">Estudante</th>
                      <th className="p-3.5">Campus / Curso</th>
                      <th className="p-3.5 text-right">IRA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {rankingFiltrado.map((aluno, idx) => (
                      <tr key={`${aluno.nome}-${idx}`} className="hover:bg-zinc-900">
                        <td className="p-3.5 font-black text-emerald-400">{idx + 1}º</td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            {aluno.foto_url ? (
                              <img
                                src={aluno.foto_url}
                                alt={aluno.nome}
                                className="h-9 w-9 rounded-full object-cover"
                              />
                            ) : (
                              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-800 text-xs font-bold">
                                {aluno.nome[0]}
                              </div>
                            )}
                            <span className="flex items-center gap-1 font-semibold text-white">
                              {aluno.nome}
                              <span title="Validado via SUAP">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className="p-3.5 text-xs text-zinc-400">
                          <strong className="text-zinc-200">{aluno.campus}</strong> • {aluno.curso}
                        </td>
                        <td className="p-3.5 text-right font-mono text-base font-bold text-emerald-400">
                          {Number(aluno.ira).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-zinc-900 py-6 text-center text-xs text-zinc-500">
        OutroIFCALC • Ferramenta independente feita por estudantes. Não substitui o SUAP oficial do IFRN.
      </footer>
    </div>
  );
}
