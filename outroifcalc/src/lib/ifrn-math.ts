export type Regime = "anual" | "semestral";

export interface ResultadoCalculo {
  mediaParcial: number | null;
  situacao: "Aprovado" | "Prova Final" | "Reprovado" | "Cursando";
  notaNecessariaDireto: number | null;
  impossivelDireto: boolean;
  notaMinimaFinal: number | null;
  mediaFinalComNaf: number | null;
}

export function calcularDisciplina(
  regime: Regime,
  notas: (number | null)[],
  naf: number | null = null,
  frequencia: number = 100
): ResultadoCalculo {
  const pesos = regime === "anual" ? [2, 2, 3, 3] : [2, 3];
  const somaPesos = regime === "anual" ? 10 : 5;
  const metaPontos = 60 * somaPesos;

  if (frequencia < 75) {
    return {
      mediaParcial: null,
      situacao: "Reprovado",
      notaNecessariaDireto: null,
      impossivelDireto: true,
      notaMinimaFinal: null,
      mediaFinalComNaf: null,
    };
  }

  let pontosObtidos = 0;
  let pesoLancado = 0;
  let pesoRestante = 0;

  pesos.forEach((peso, idx) => {
    const n = notas[idx];
    if (n !== null && n !== undefined && !Number.isNaN(n)) {
      pontosObtidos += n * peso;
      pesoLancado += peso;
    } else {
      pesoRestante += peso;
    }
  });

  // Ainda faltam etapas
  if (pesoRestante > 0) {
    const mediaAtual = pesoLancado > 0 ? Number((pontosObtidos / pesoLancado).toFixed(1)) : null;
    const pontosFaltantes = metaPontos - pontosObtidos;
    const necessaria = Math.max(0, Math.ceil(pontosFaltantes / pesoRestante));

    return {
      mediaParcial: mediaAtual,
      situacao: "Cursando",
      notaNecessariaDireto: necessaria <= 100 ? necessaria : null,
      impossivelDireto: necessaria > 100,
      notaMinimaFinal: null,
      mediaFinalComNaf: null,
    };
  }

  // Todas as etapas lançadas
  const md = Math.round(pontosObtidos / somaPesos);

  if (md >= 60) {
    return {
      mediaParcial: md,
      situacao: "Aprovado",
      notaNecessariaDireto: null,
      impossivelDireto: false,
      notaMinimaFinal: null,
      mediaFinalComNaf: md,
    };
  }

  if (md < 20) {
    return {
      mediaParcial: md,
      situacao: "Reprovado",
      notaNecessariaDireto: null,
      impossivelDireto: true,
      notaMinimaFinal: null,
      mediaFinalComNaf: md,
    };
  }

  // Prova Final (20 <= MD < 60): testa todas as fórmulas oficiais de substituição do IFRN
  const candidatosNaf: number[] = [];
  candidatosNaf.push(Math.ceil(120 - md)); // (MD + NAF) / 2 >= 60

  pesos.forEach((pesoSubstituido, idxSubstituido) => {
    let somaOutras = 0;
    pesos.forEach((p, idx) => {
      if (idx !== idxSubstituido) {
        somaOutras += (notas[idx] ?? 0) * p;
      }
    });
    const nafNecessario = Math.ceil((metaPontos - somaOutras) / pesoSubstituido);
    candidatosNaf.push(nafNecessario);
  });

  const validos = candidatosNaf.filter((v) => v <= 100).map((v) => Math.max(0, v));
  const notaMinimaFinal = validos.length > 0 ? Math.min(...validos) : null;

  let mediaFinalComNaf: number | null = null;
  let situacao: ResultadoCalculo["situacao"] = "Prova Final";

  if (naf !== null && !Number.isNaN(naf)) {
    const mediasPossiveis: number[] = [Math.round((md + naf) / 2)];
    pesos.forEach((_, idxSubstituido) => {
      let soma = 0;
      pesos.forEach((p, idx) => {
        const valor = idx === idxSubstituido ? naf : (notas[idx] ?? 0);
        soma += valor * p;
      });
      mediasPossiveis.push(Math.round(soma / somaPesos));
    });
    mediaFinalComNaf = Math.max(...mediasPossiveis);
    situacao = mediaFinalComNaf >= 60 ? "Aprovado" : "Reprovado";
  }

  return {
    mediaParcial: md,
    situacao,
    notaNecessariaDireto: null,
    impossivelDireto: false,
    notaMinimaFinal,
    mediaFinalComNaf,
  };
}