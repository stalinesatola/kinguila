export type MoedaCodigo = "USD" | "EUR";

export type MercadoId = "bna" | "kinguila" | "bancos" | "casas";

export type Lado = {
  compra: number | null;
  venda: number | null;
};

export type LadoComAnterior = Lado & {
  anterior?: Lado;
};

export type MercadoSnapshot = {
  id: MercadoId;
  nome: string;
  detalhe: string;
  fonte: string;
  fonteUrl: string;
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
  desactualizado: boolean;
  erros: ErroFonte[];
  mercados: MercadoSnapshot[];
};

export const ORDEM_MERCADOS: MercadoId[] = ["bna", "kinguila", "bancos", "casas"];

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
  "As taxas são indicativas e podem estar desactualizadas. A taxa do BNA é a de referência oficial. As taxas de bancos comerciais, casas de câmbio e kinguila são recolhidas a partir de fontes públicas e não constituem oferta de transacção. Em Angola, o câmbio deve ser feito apenas em instituições autorizadas pelo BNA. A comercialização de moeda por entidades não credenciadas é ilegal. Fontes: Banco Nacional de Angola (bna.ao) e AngoCâmbio (angocambio.ao).";

const IDS = new Set<string>(ORDEM_MERCADOS);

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
  if (s.mercados.length !== ORDEM_MERCADOS.length) return false;
  return s.mercados.every((m, i) => {
    if (!m || typeof m !== "object") return false;
    return m.id === ORDEM_MERCADOS[i] && IDS.has(m.id) && ladoValido(m.moedas?.USD) && ladoValido(m.moedas?.EUR);
  });
}
