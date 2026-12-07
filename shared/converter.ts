import type { Lado, MoedaCodigo } from "./tipos";

export type MoedaConversor = "AOA" | MoedaCodigo;
export type Intencao = "comprar" | "vender";

/** O número da célula Compra ou Venda. Cartão e conversor leem esta função. */
export function taxaDoLado(lado: Lado | undefined, qual: "compra" | "venda"): number | null {
  const taxa = lado?.[qual] ?? null;
  return typeof taxa === "number" && Number.isFinite(taxa) ? taxa : null;
}

/** Kz → moeda usa a venda do cartão; moeda → Kz usa a compra do cartão. */
export function taxaDoSentido(
  lado: Lado | undefined,
  kwanzaParaMoeda: boolean,
): number | null {
  return taxaDoLado(lado, kwanzaParaMoeda ? "venda" : "compra");
}

/** Comprar moeda estrangeira usa a venda; vender moeda estrangeira usa a compra. */
export function taxaDaIntencao(lado: Lado, intencao: Intencao): number | null {
  const taxa = taxaDoSentido(lado, intencao === "comprar");
  if (taxa == null || taxa <= 0) return null;
  return taxa;
}

export function converter(
  montante: number,
  de: MoedaConversor,
  para: MoedaConversor,
  taxaKzPorUnidade: number,
): number | null {
  if (!Number.isFinite(montante) || montante < 0) return null;
  if (!Number.isFinite(taxaKzPorUnidade) || taxaKzPorUnidade <= 0) return null;
  if (de === para) return montante;
  if (de === "AOA" && estrangeira(para)) return montante / taxaKzPorUnidade;
  if (para === "AOA" && estrangeira(de)) return montante * taxaKzPorUnidade;
  return null;
}

function estrangeira(moeda: MoedaConversor): moeda is MoedaCodigo {
  return moeda === "USD" || moeda === "EUR" || moeda === "ZAR";
}

export function parseMontante(raw: string): number | null {
  let t = raw.trim().replace(/\s+/g, "");
  if (!t) return null;
  if (t.includes(",") && t.includes(".")) {
    t = t.replace(/\./g, "").replace(",", ".");
  } else if (t.includes(",")) {
    t = t.replace(",", ".");
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
