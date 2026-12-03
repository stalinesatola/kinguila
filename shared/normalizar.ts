import { estimarTaxa, textoMargem, type MercadoEstimado, type Spreads } from "./spreads";
import {
  FONTE_ANGO,
  FONTE_BNA,
  MERCADO_META,
  ORDEM_MERCADOS,
  type ErroFonte,
  type Lado,
  type MercadoId,
  type MercadoSnapshot,
  type MoedaCodigo,
  type OrigemTaxa,
  type Snapshot,
} from "./tipos";
import { normalizarDataAngo, parseNumeroObrigatorio, parseNumeroOpcional } from "./numeros";

export type BnaQuote = {
  moeda: MoedaCodigo;
  tipo: "B" | "G";
  taxa: number;
  data: string | null;
};

export type AngoLado = {
  compra: number;
  venda: number;
  anteriorCompra: number | null;
  anteriorVenda: number | null;
};

export type AngoCarta = {
  id: MercadoId;
  dataFonte: string | null;
  moedas: Record<MoedaCodigo, AngoLado>;
};

export type FonteBna =
  | { ok: true; quotes: BnaQuote[]; avisos: string[] }
  | { ok: false; mensagem: string };

export type FonteAngo =
  | { ok: true; cartas: Partial<Record<MercadoId, AngoCarta>>; avisos: string[] }
  | { ok: false; mensagem: string };

const CARTAS_ANGO: { id: MercadoId; bloco: string; prefixo: string; nome: string }[] = [
  { id: "bna", bloco: "taxaBNA", prefixo: "taxaBNA", nome: "taxa BNA" },
  { id: "bancos", bloco: "taxaBancoComercial", prefixo: "taxaBancoComercial", nome: "bancos comerciais" },
  { id: "casas", bloco: "taxaCasaCambio", prefixo: "taxaCasaCambio", nome: "casa de câmbio" },
  { id: "kinguila", bloco: "taxaParalelo", prefixo: "taxaParalelo", nome: "kinguila" },
];

export function parseBnaResposta(body: unknown): BnaQuote {
  if (!body || typeof body !== "object") throw new Error("resposta BNA inválida");
  const rec = body as { success?: unknown; genericResponse?: unknown };
  if (rec.success !== true) throw new Error("BNA indicou insucesso");
  if (!Array.isArray(rec.genericResponse) || rec.genericResponse.length === 0) {
    throw new Error("BNA sem taxa na resposta");
  }
  const row = rec.genericResponse[0];
  if (!row || typeof row !== "object") throw new Error("BNA sem taxa na resposta");
  const item = row as Record<string, unknown>;
  const taxa = parseNumeroObrigatorio(item.taxa, "taxa inválida");
  if (taxa <= 0) throw new Error("taxa BNA inválida");
  const codigo = String(item.codigoMoeda ?? "").trim().toUpperCase();
  if (codigo !== "USD" && codigo !== "EUR") {
    throw new Error(`moeda BNA não suportada: ${codigo || "vazia"}`);
  }
  const dataRaw = typeof item.data === "string" ? item.data.trim() : "";
  return {
    moeda: codigo,
    tipo: ladoBna(item),
    taxa,
    data: /^\d{4}-\d{2}-\d{2}$/.test(dataRaw) ? dataRaw : null,
  };
}

function ladoBna(item: Record<string, unknown>): "B" | "G" {
  const tipo = String(item.tipoCambio ?? "").trim().toUpperCase();
  if (tipo === "B" || tipo === "G") return tipo;
  const desc = String(item.descricaoTipoCambio ?? "").toUpperCase();
  if (desc.includes("VENDA")) return "B";
  if (desc.includes("COMPRA")) return "G";
  throw new Error("tipo de câmbio BNA desconhecido");
}

export function parseAngoCambio(body: unknown): { cartas: Partial<Record<MercadoId, AngoCarta>>; avisos: string[] } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("resposta AngoCâmbio inválida");
  }
  const root = body as Record<string, unknown>;
  const cartas: Partial<Record<MercadoId, AngoCarta>> = {};
  const avisos: string[] = [];
  for (const spec of CARTAS_ANGO) {
    try {
      cartas[spec.id] = parseCartaAngo(root[spec.bloco], spec);
    } catch (error) {
      const texto = error instanceof Error ? error.message : "bloco inválido";
      avisos.push(`${spec.nome}: ${texto}`);
    }
  }
  if (Object.keys(cartas).length === 0) {
    throw new Error(avisos.join("; ") || "AngoCâmbio sem cartões");
  }
  return { cartas, avisos };
}

function parseCartaAngo(
  bloco: unknown,
  spec: (typeof CARTAS_ANGO)[number],
): AngoCarta {
  if (!bloco || typeof bloco !== "object") throw new Error("bloco em falta");
  const rec = bloco as Record<string, unknown>;
  const usdVenda = cotacao(rec[`${spec.prefixo}USDHomeVenda`]);
  const usdCompra = cotacao(rec[`${spec.prefixo}USDHomeCompra`]);
  const eurVenda = cotacao(rec[`${spec.prefixo}EURHomeVenda`]);
  const eurCompra = cotacao(rec[`${spec.prefixo}EURHomeCompra`]);
  return {
    id: spec.id,
    dataFonte: normalizarDataAngo(rec[`${spec.prefixo}UltimaData`]),
    moedas: {
      USD: {
        venda: usdVenda.preco,
        compra: usdCompra.preco,
        anteriorVenda: usdVenda.anterior,
        anteriorCompra: usdCompra.anterior,
      },
      EUR: {
        venda: eurVenda.preco,
        compra: eurCompra.preco,
        anteriorVenda: eurVenda.anterior,
        anteriorCompra: eurCompra.anterior,
      },
    },
  };
}

function cotacao(v: unknown): { preco: number; anterior: number | null } {
  if (!v || typeof v !== "object") throw new Error("cotação em falta");
  const rec = v as Record<string, unknown>;
  const preco = parseNumeroObrigatorio(rec.preco, "preço inválido");
  if (preco <= 0) throw new Error("preço inválido");
  return { preco, anterior: parseNumeroOpcional(rec.taxaAnterior) };
}

export function montarSnapshot(input: {
  now: Date;
  anterior: Snapshot | null;
  bna: FonteBna;
  /** Null quando o BNA veio completo e a AngoCâmbio não foi consultada. */
  ango: FonteAngo | null;
  spreads: Spreads;
}): Snapshot {
  const erros: ErroFonte[] = [];
  if (!input.bna.ok) erros.push({ fonte: "bna", mensagem: input.bna.mensagem });
  else if (input.bna.quotes.length === 0) erros.push({ fonte: "bna", mensagem: "sem taxas na resposta" });
  else if (input.bna.avisos.length > 0) {
    erros.push({ fonte: "bna", mensagem: input.bna.avisos.join("; ") });
  }

  if (input.ango && !input.ango.ok) erros.push({ fonte: "angocambio", mensagem: input.ango.mensagem });
  else if (input.ango?.ok && input.ango.avisos.length > 0) {
    erros.push({ fonte: "angocambio", mensagem: input.ango.avisos.join("; ") });
  }

  const quotes = input.bna.ok ? input.bna.quotes : [];
  const cartas = input.ango?.ok ? input.ango.cartas : {};
  const dataOficial = dataMaisRecente(quotes);
  const mercados = ORDEM_MERCADOS.map((id) => {
    if (id === "bna") {
      return montarBna(quotes, cartas.bna, dataOficial, mercadoAnterior(input.anterior, id));
    }
    return montarEstimado(id, quotes, cartas[id], dataOficial, input.spreads, mercadoAnterior(input.anterior, id));
  });

  return {
    versao: 1,
    actualizadoEm: input.now.toISOString(),
    fuso: "Africa/Luanda",
    metodo: metodoDe(mercados),
    desactualizado: erros.length > 0 || mercados.some((m) => m.desactualizado),
    erros,
    mercados,
  };
}

function mercadoAnterior(anterior: Snapshot | null, id: MercadoId): MercadoSnapshot | undefined {
  return anterior?.mercados.find((m) => m.id === id);
}

type LadoMontado = {
  compra: number | null;
  venda: number | null;
  anterior?: Lado;
  de: { compra: OrigemTaxa | null; venda: OrigemTaxa | null };
};

function montarBna(
  quotes: BnaQuote[],
  fallback: AngoCarta | undefined,
  dataOficial: string | null,
  anterior: MercadoSnapshot | undefined,
): MercadoSnapshot {
  const usd = ladoOficial("USD", quotes, fallback, anterior);
  const eur = ladoOficial("EUR", quotes, fallback, anterior);
  if (!temValor(usd, eur)) {
    if (anterior) {
      return copiaDesactualizada(anterior, "A mostrar o último valor do BNA; as fontes falharam nesta actualização.");
    }
    return vazio("bna", ["Sem leitura do BNA nem da taxa BNA da AngoCâmbio."]);
  }

  const origem = origemDosLados(usd, eur);
  const soAngo = origem === "angocambio";
  const notas: string[] = [];
  if (soAngo) {
    notas.push("REST oficial do BNA indisponível nesta actualização. A mostrar a taxa BNA publicada pela AngoCâmbio.");
  } else if (origem === "misto") {
    notas.push("Parte dos valores é a taxa BNA publicada pela AngoCâmbio, porque o REST oficial não devolveu todos os pares.");
  }

  return {
    ...baseMercado("bna", soAngo ? "AngoCâmbio (taxa BNA)" : FONTE_BNA.nome, soAngo ? FONTE_ANGO.url : FONTE_BNA.url),
    origem,
    estimativa: false,
    dataFonte: soAngo ? (fallback?.dataFonte ?? null) : dataOficial,
    moedas: { USD: publicar(usd), EUR: publicar(eur) },
    desactualizado: false,
    notas,
  };
}

function montarEstimado(
  id: MercadoEstimado,
  quotes: BnaQuote[],
  carta: AngoCarta | undefined,
  dataOficial: string | null,
  spreads: Spreads,
  anterior: MercadoSnapshot | undefined,
): MercadoSnapshot {
  const margem = spreads.mercados[id];
  const usd = ladoEstimado("USD", quotes, carta, margem, spreads.casasDecimais, anterior);
  const eur = ladoEstimado("EUR", quotes, carta, margem, spreads.casasDecimais, anterior);
  if (!temValor(usd, eur)) {
    if (anterior) {
      return copiaDesactualizada(anterior, "A mostrar o último valor; o BNA e a AngoCâmbio falharam nesta actualização.");
    }
    return vazio(id, ["Sem taxa oficial do BNA nem valor da AngoCâmbio."]);
  }

  const origem = origemDosLados(usd, eur);
  const venda = textoMargem(margem.venda);
  const compra = textoMargem(margem.compra);
  const notas: string[] = [];
  if (origem === "estimativa") {
    notas.push(
      `Estimativa com base no BNA: venda +${venda} e compra +${compra}. Calibrada em ${spreads.calibradoEm}.`,
    );
  } else if (origem === "angocambio") {
    notas.push("REST oficial do BNA indisponível. A mostrar o valor publicado pela AngoCâmbio, não a estimativa.");
  } else {
    notas.push(
      `Onde há taxa oficial, a estimativa usa venda +${venda} e compra +${compra} (calibrada em ${spreads.calibradoEm}). Onde faltou, usa-se a AngoCâmbio.`,
    );
  }

  const soAngo = origem === "angocambio";
  return {
    ...baseMercado(id, soAngo ? FONTE_ANGO.nome : "Estimativa com base no BNA", soAngo ? FONTE_ANGO.url : FONTE_BNA.url),
    origem,
    estimativa: origem === "estimativa",
    dataFonte: soAngo ? (carta?.dataFonte ?? null) : dataOficial,
    moedas: { USD: publicar(usd), EUR: publicar(eur) },
    desactualizado: false,
    notas,
  };
}

function ladoOficial(
  moeda: MoedaCodigo,
  quotes: BnaQuote[],
  fallback: AngoCarta | undefined,
  anterior: MercadoSnapshot | undefined,
): LadoMontado {
  const vendaQ = quotes.find((q) => q.moeda === moeda && q.tipo === "B");
  const compraQ = quotes.find((q) => q.moeda === moeda && q.tipo === "G");
  const fb = fallback?.moedas[moeda];
  const venda = vendaQ ? vendaQ.taxa : fb ? fb.venda : null;
  const compra = compraQ ? compraQ.taxa : fb ? fb.compra : null;
  const anteriorAngo =
    fb && (!vendaQ || !compraQ)
      ? {
          compra: compraQ ? null : fb.anteriorCompra,
          venda: vendaQ ? null : fb.anteriorVenda,
        }
      : undefined;
  return fecharLado(
    compra,
    venda,
    { compra: compraQ ? "bna" : fb && compra != null ? "angocambio" : null, venda: vendaQ ? "bna" : fb && venda != null ? "angocambio" : null },
    anterior?.moedas[moeda],
    anteriorAngo,
  );
}

function ladoEstimado(
  moeda: MoedaCodigo,
  quotes: BnaQuote[],
  carta: AngoCarta | undefined,
  margem: { compra: number; venda: number },
  casas: number,
  anterior: MercadoSnapshot | undefined,
): LadoMontado {
  const vendaQ = quotes.find((q) => q.moeda === moeda && q.tipo === "B");
  const compraQ = quotes.find((q) => q.moeda === moeda && q.tipo === "G");
  const fb = carta?.moedas[moeda];
  const venda = vendaQ ? estimarTaxa(vendaQ.taxa, margem.venda, casas) : fb ? fb.venda : null;
  const compra = compraQ ? estimarTaxa(compraQ.taxa, margem.compra, casas) : fb ? fb.compra : null;
  const anteriorAngo = fb
    ? {
        compra: compraQ ? null : fb.anteriorCompra,
        venda: vendaQ ? null : fb.anteriorVenda,
      }
    : undefined;
  return fecharLado(
    compra,
    venda,
    {
      compra: compraQ ? "estimativa" : fb && compra != null ? "angocambio" : null,
      venda: vendaQ ? "estimativa" : fb && venda != null ? "angocambio" : null,
    },
    anterior?.moedas[moeda],
    anteriorAngo,
  );
}

function fecharLado(
  compra: number | null,
  venda: number | null,
  de: LadoMontado["de"],
  previo: Lado | undefined,
  ango: Lado | undefined,
): LadoMontado {
  const atual = { compra, venda };
  return { ...atual, de, anterior: escolherAnterior(previo, ango, atual) };
}

function escolherAnterior(previo: Lado | undefined, ango: Lado | undefined, atual: Lado): Lado | undefined {
  const compra = previo?.compra ?? ango?.compra ?? null;
  const venda = previo?.venda ?? ango?.venda ?? null;
  if (compra == null && venda == null) return undefined;
  if (compra === atual.compra && venda === atual.venda) return undefined;
  return { compra, venda };
}

function publicar(l: LadoMontado): MercadoSnapshot["moedas"]["USD"] {
  if (!l.anterior) return { compra: l.compra, venda: l.venda };
  return { compra: l.compra, venda: l.venda, anterior: l.anterior };
}

function temValor(usd: LadoMontado, eur: LadoMontado): boolean {
  return [usd, eur].some((l) => l.compra != null || l.venda != null);
}

function origemDosLados(usd: LadoMontado, eur: LadoMontado): OrigemTaxa {
  const presentes = [usd.de.compra, usd.de.venda, eur.de.compra, eur.de.venda].filter((x): x is OrigemTaxa => x != null);
  if (presentes.length === 0) return "bna";
  return presentes.every((x) => x === presentes[0]) ? presentes[0] : "misto";
}

function dataMaisRecente(quotes: BnaQuote[]): string | null {
  const datas = quotes.map((q) => q.data).filter((d): d is string => Boolean(d));
  return datas.sort().at(-1) ?? null;
}

function metodoDe(mercados: MercadoSnapshot[]): Snapshot["metodo"] {
  if (mercados.every((m) => m.desactualizado)) return "cache";
  const origens = mercados.filter((m) => !m.desactualizado).map((m) => m.origem);
  const usouAngo = origens.some((o) => o === "angocambio" || o === "misto");
  const usouOficial = origens.some((o) => o === "bna" || o === "estimativa" || o === "misto");
  if (usouAngo && usouOficial) return "misto";
  if (usouAngo) return "angocambio";
  return "bna";
}

function baseMercado(
  id: MercadoId,
  fonte: string,
  fonteUrl: string,
): Pick<MercadoSnapshot, "id" | "nome" | "detalhe" | "aviso" | "fonte" | "fonteUrl"> {
  const meta = MERCADO_META[id];
  return {
    id,
    nome: meta.nome,
    detalhe: meta.detalhe,
    aviso: meta.aviso,
    fonte,
    fonteUrl,
  };
}

function vazio(id: MercadoId, notas: string[]): MercadoSnapshot {
  const oficial = id === "bna";
  return {
    ...baseMercado(id, oficial ? FONTE_BNA.nome : "Estimativa com base no BNA", FONTE_BNA.url),
    origem: oficial ? "bna" : "estimativa",
    estimativa: !oficial,
    dataFonte: null,
    moedas: {
      USD: { compra: null, venda: null },
      EUR: { compra: null, venda: null },
    },
    desactualizado: true,
    notas,
  };
}

function copiaDesactualizada(prev: MercadoSnapshot, motivo: string): MercadoSnapshot {
  return {
    ...prev,
    moedas: {
      USD: { ...prev.moedas.USD },
      EUR: { ...prev.moedas.EUR },
    },
    aviso: MERCADO_META[prev.id].aviso,
    desactualizado: true,
    notas: [motivo],
  };
}

export function impressaoTaxas(snapshot: Snapshot): string {
  return JSON.stringify(
    snapshot.mercados.map((m) => ({
      id: m.id,
      dataFonte: m.dataFonte,
      USD: { c: m.moedas.USD.compra, v: m.moedas.USD.venda },
      EUR: { c: m.moedas.EUR.compra, v: m.moedas.EUR.venda },
    })),
  );
}

export function temAlgumValor(snapshot: Snapshot): boolean {
  return snapshot.mercados.some((m) =>
    [m.moedas.USD, m.moedas.EUR].some((l) => l.compra != null || l.venda != null),
  );
}
