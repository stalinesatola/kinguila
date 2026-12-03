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
  ango: FonteAngo;
}): Snapshot {
  const erros: ErroFonte[] = [];
  if (!input.bna.ok) erros.push({ fonte: "bna", mensagem: input.bna.mensagem });
  else if (input.bna.quotes.length === 0) erros.push({ fonte: "bna", mensagem: "sem taxas na resposta" });
  else if (input.bna.avisos.length > 0) {
    erros.push({ fonte: "bna", mensagem: input.bna.avisos.join("; ") });
  }

  if (!input.ango.ok) erros.push({ fonte: "angocambio", mensagem: input.ango.mensagem });
  else if (input.ango.avisos.length > 0) {
    erros.push({ fonte: "angocambio", mensagem: input.ango.avisos.join("; ") });
  }

  const angoCartas = input.ango.ok ? input.ango.cartas : {};
  const mercados = ORDEM_MERCADOS.map((id) => {
    if (id === "bna") {
      return mercadoBna(input.bna, angoCartas.bna, mercadoAnterior(input.anterior, "bna"));
    }
    return mercadoAngo(id, input.ango, mercadoAnterior(input.anterior, id));
  });

  return {
    versao: 1,
    actualizadoEm: input.now.toISOString(),
    fuso: "Africa/Luanda",
    desactualizado: erros.length > 0 || mercados.some((m) => m.desactualizado),
    erros,
    mercados,
  };
}

function mercadoAnterior(anterior: Snapshot | null, id: MercadoId): MercadoSnapshot | undefined {
  return anterior?.mercados.find((m) => m.id === id);
}

function mercadoBna(
  bna: FonteBna,
  fallback: AngoCarta | undefined,
  anterior: MercadoSnapshot | undefined,
): MercadoSnapshot {
  const quotes = bna.ok ? bna.quotes : [];
  const usd = escolherLado("USD", quotes, fallback);
  const eur = escolherLado("EUR", quotes, fallback);
  const origens = new Set([...usd.origens, ...eur.origens]);
  const temValor = [usd, eur].some((l) => l.compra != null || l.venda != null);

  if (!temValor) {
    if (anterior) {
      return copiaDesactualizada(anterior, "A mostrar o último valor do BNA; as fontes falharam nesta actualização.");
    }
    return vazio("bna", ["Sem leitura do BNA nem da taxa BNA da AngoCâmbio."]);
  }

  const datas = quotes.map((q) => q.data).filter((d): d is string => Boolean(d));
  const dataOficial = datas.sort().at(-1) ?? null;
  const soFallback = origens.has("ango") && !origens.has("bna");
  const misto = origens.has("bna") && origens.has("ango");
  const notas: string[] = [];
  if (soFallback) {
    notas.push("REST oficial do BNA indisponível nesta actualização. A mostrar a taxa BNA publicada pela AngoCâmbio.");
  } else if (misto) {
    notas.push("A data é a do REST oficial do BNA. Valores em falta foram preenchidos com a taxa BNA da AngoCâmbio.");
  }

  return {
    ...baseMercado("bna"),
    fonte: soFallback ? "AngoCâmbio (taxa BNA)" : FONTE_BNA.nome,
    fonteUrl: soFallback ? FONTE_ANGO.url : FONTE_BNA.url,
    dataFonte: soFallback ? (fallback?.dataFonte ?? null) : dataOficial,
    moedas: {
      USD: ladoPublico(usd),
      EUR: ladoPublico(eur),
    },
    desactualizado: false,
    notas,
  };
}

function escolherLado(moeda: MoedaCodigo, quotes: BnaQuote[], fallback: AngoCarta | undefined) {
  const oficialVenda = quotes.find((q) => q.moeda === moeda && q.tipo === "B");
  const oficialCompra = quotes.find((q) => q.moeda === moeda && q.tipo === "G");
  const fb = fallback?.moedas[moeda];
  const origens = new Set<"bna" | "ango">();
  let venda: number | null = null;
  let compra: number | null = null;
  if (oficialVenda) {
    venda = oficialVenda.taxa;
    origens.add("bna");
  } else if (fb) {
    venda = fb.venda;
    origens.add("ango");
  }
  if (oficialCompra) {
    compra = oficialCompra.taxa;
    origens.add("bna");
  } else if (fb) {
    compra = fb.compra;
    origens.add("ango");
  }
  const anterior =
    !oficialVenda && !oficialCompra && fb
      ? { compra: fb.anteriorCompra, venda: fb.anteriorVenda }
      : undefined;
  return { compra, venda, origens, anterior };
}

function ladoPublico(l: { compra: number | null; venda: number | null; anterior?: Lado }): MercadoSnapshot["moedas"]["USD"] {
  if (!l.anterior || (l.anterior.compra == null && l.anterior.venda == null)) {
    return { compra: l.compra, venda: l.venda };
  }
  return { compra: l.compra, venda: l.venda, anterior: l.anterior };
}

function mercadoAngo(
  id: Exclude<MercadoId, "bna">,
  ango: FonteAngo,
  anterior: MercadoSnapshot | undefined,
): MercadoSnapshot {
  if (ango.ok && ango.cartas[id]) return mercadoDeAngo(ango.cartas[id]);
  const motivo = ango.ok
    ? "A mostrar o último valor; este cartão não veio na resposta da AngoCâmbio."
    : "A mostrar o último valor; a AngoCâmbio falhou nesta actualização.";
  if (anterior) return copiaDesactualizada(anterior, motivo);
  return vazio(id, [ango.ok ? "Cartão em falta na AngoCâmbio." : "AngoCâmbio indisponível e sem valor anterior."]);
}

function mercadoDeAngo(carta: AngoCarta): MercadoSnapshot {
  return {
    ...baseMercado(carta.id),
    fonte: FONTE_ANGO.nome,
    fonteUrl: FONTE_ANGO.url,
    dataFonte: carta.dataFonte,
    moedas: {
      USD: ladoDeAngo(carta.moedas.USD),
      EUR: ladoDeAngo(carta.moedas.EUR),
    },
    desactualizado: false,
    notas: [],
  };
}

function ladoDeAngo(l: AngoLado): MercadoSnapshot["moedas"]["USD"] {
  const anterior =
    l.anteriorCompra == null && l.anteriorVenda == null
      ? undefined
      : { compra: l.anteriorCompra, venda: l.anteriorVenda };
  return anterior
    ? { compra: l.compra, venda: l.venda, anterior }
    : { compra: l.compra, venda: l.venda };
}

function baseMercado(id: MercadoId): Pick<MercadoSnapshot, "id" | "nome" | "detalhe" | "aviso" | "fonte" | "fonteUrl"> {
  const meta = MERCADO_META[id];
  const fonte = id === "bna" ? FONTE_BNA : FONTE_ANGO;
  return {
    id,
    nome: meta.nome,
    detalhe: meta.detalhe,
    aviso: meta.aviso,
    fonte: fonte.nome,
    fonteUrl: fonte.url,
  };
}

function vazio(id: MercadoId, notas: string[]): MercadoSnapshot {
  return {
    ...baseMercado(id),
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
