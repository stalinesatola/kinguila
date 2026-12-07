import type { MercadoId } from "../shared/tipos";

export const ORDEM_NAV = ["bna", "kinguila", "bancos", "conversor", "casas", "digital"] as const;

export type Vista = (typeof ORDEM_NAV)[number];

export const ROTULO_NAV: Record<Vista, string> = {
  bna: "BNA",
  kinguila: "Kinguila",
  bancos: "Bancos",
  conversor: "Conversor",
  casas: "Câmbio",
  digital: "Digital",
};

const CHAVE_VISTA = "kinguila.vista";
const CHAVE_FONTE = "kinguila.fonte";

export function eVista(valor: unknown): valor is Vista {
  return typeof valor === "string" && (ORDEM_NAV as readonly string[]).includes(valor);
}

export function eFonte(valor: unknown): valor is MercadoId {
  return valor === "bna" || valor === "kinguila" || valor === "bancos" || valor === "casas" || valor === "digital";
}

type Leitura = { getItem(chave: string): string | null };
type Escrita = { setItem(chave: string, valor: string): void };

export function lerVista(armazenamento: Leitura | null | undefined): Vista {
  try {
    const valor = armazenamento?.getItem(CHAVE_VISTA);
    return eVista(valor) ? valor : "kinguila";
  } catch {
    return "kinguila";
  }
}

export function guardarVista(armazenamento: Escrita | null | undefined, vista: Vista): void {
  try {
    armazenamento?.setItem(CHAVE_VISTA, vista);
  } catch {
    /* modo privado ou armazenamento indisponível */
  }
}

export function lerFonte(armazenamento: Leitura | null | undefined): MercadoId {
  try {
    const valor = armazenamento?.getItem(CHAVE_FONTE);
    return eFonte(valor) ? valor : "kinguila";
  } catch {
    return "kinguila";
  }
}

export function guardarFonte(armazenamento: Escrita | null | undefined, fonte: MercadoId): void {
  try {
    armazenamento?.setItem(CHAVE_FONTE, fonte);
  } catch {
    /* modo privado ou armazenamento indisponível */
  }
}

export function armazenamentoLocal(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
