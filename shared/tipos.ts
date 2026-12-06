export const MOEDAS = ["USD", "EUR", "ZAR"] as const;

export type MoedaCodigo = (typeof MOEDAS)[number];

export type MercadoId = "bna" | "kinguila" | "bancos" | "casas" | "digital";

export type Lado = {
  compra: number | null;
  venda: number | null;
};

export type LadoComAnterior = Lado & {
  anterior?: Lado;
};

/** bna = REST oficial; estimativa = margem sobre o BNA; angocambio = valor publicado; misto = os dois. */
export type OrigemTaxa = "bna" | "estimativa" | "angocambio" | "misto" | "unitransfer";

/** bna = oficial + estimativas; angocambio = reserva; misto = os dois; cache = último ficheiro. */
export type MetodoSnapshot = "bna" | "angocambio" | "misto" | "cache";

export type MercadoSnapshot = {
  id: MercadoId;
  nome: string;
  detalhe: string;
  fonte: string;
  fonteUrl: string;
  origem: OrigemTaxa;
  /** Verdadeiro só quando o cartão inteiro é uma estimativa sobre o BNA oficial. */
  estimativa: boolean;
  /** YYYY-MM-DD (BNA) ou ISO 8601 com fuso (AngoCâmbio, assumido Africa/Luanda). */
  dataFonte: string | null;
  moedas: Record<MoedaCodigo, LadoComAnterior>;
  desactualizado: boolean;
  notas: string[];
  aviso: string | null;
};

export type ErroFonte = {
  fonte: "bna" | "angocambio";
  mensagem: string;
};

export type Snapshot = {
  versao: 1;
  actualizadoEm: string;
  fuso: "Africa/Luanda";
  metodo: MetodoSnapshot;
  desactualizado: boolean;
  erros: ErroFonte[];
  mercados: MercadoSnapshot[];
};

export const ORDEM_MERCADOS: MercadoId[] = ["bna", "kinguila", "bancos", "casas", "digital"];

export const MERCADO_META: Record<
  MercadoId,
  { nome: string; detalhe: string; aviso: string | null }
> = {
  bna: {
    nome: "BNA",
    detalhe: "Taxa de referência",
    aviso: null,
  },
  kinguila: {
    nome: "Kinguila",
    detalhe: "Mercado paralelo",
    aviso: "Taxa do mercado informal, apenas para informação. Não é uma oferta de câmbio.",
  },
  bancos: {
    nome: "Bancos comerciais",
    detalhe: "Taxas anunciadas",
    aviso: null,
  },
  casas: {
    nome: "Casa de câmbio",
    detalhe: "Casas de câmbio",
    aviso: null,
  },
  digital: {
    nome: "Digital",
    detalhe: "Mercado digital",
    aviso: "A compra não foi observada: é estimada pela razão compra/venda do Kinguila. Não é uma oferta.",
  },
};

export const FONTE_BNA = {
  nome: "Banco Nacional de Angola",
  url: "https://www.bna.ao",
} as const;

export const FONTE_ANGO = {
  nome: "AngoCâmbio",
  url: "https://angocambio.ao",
} as const;

export const AVISO_LEGAL =
  "As taxas são indicativas e podem estar desactualizadas. A taxa do BNA é a de referência oficial. As taxas de bancos comerciais, casas de câmbio, kinguila e digital são, em primeiro lugar, estimativas calculadas sobre essa taxa. Bancos, casas e kinguila usam margens calibradas em 2 de Dezembro de 2026 a partir do boletim público da AngoCâmbio. O Digital calibra a venda em 6 de Dezembro de 2026 com uma compra real de 100 USD a 126 000 Kz; a compra desse cartão é estimada. A casa de câmbio mostra as taxas publicadas pela Unitransfer quando a leitura é válida. Se o BNA não responder, mostram-se os valores publicados pela AngoCâmbio e a fonte fica indicada. Não constituem oferta de transacção. Em Angola, o câmbio deve ser feito apenas em instituições autorizadas pelo BNA. A comercialização de moeda por entidades não credenciadas é ilegal.";

const IDS = new Set<string>(ORDEM_MERCADOS);
const ORIGENS = new Set(["bna", "estimativa", "angocambio", "misto", "unitransfer"]);
const METODOS = new Set(["bna", "angocambio", "misto", "cache"]);

function ladoValido(v: unknown): v is LadoComAnterior {
  if (!v || typeof v !== "object") return false;
  const lado = v as Partial<Lado>;
  return (
    (lado.compra === null || typeof lado.compra === "number") &&
    (lado.venda === null || typeof lado.venda === "number")
  );
}

export function isSnapshot(v: unknown): v is Snapshot {
  if (!v || typeof v !== "object") return false;
  const s = v as Partial<Snapshot>;
  if (s.versao !== 1 || typeof s.actualizadoEm !== "string" || !Array.isArray(s.mercados)) {
    return false;
  }
  if (!Array.isArray(s.erros) || typeof s.desactualizado !== "boolean") return false;
  if (typeof s.metodo !== "string" || !METODOS.has(s.metodo)) return false;
  if (s.mercados.length !== ORDEM_MERCADOS.length) return false;
  return s.mercados.every((m, i) => {
    if (!m || typeof m !== "object") return false;
    return (
      m.id === ORDEM_MERCADOS[i] &&
      IDS.has(m.id) &&
      ORIGENS.has(m.origem) &&
      typeof m.estimativa === "boolean" &&
      ladoValido(m.moedas?.USD) &&
      ladoValido(m.moedas?.EUR) &&
      ladoValido(m.moedas?.ZAR)
    );
  });
}
