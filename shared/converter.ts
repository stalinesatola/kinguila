import type { Lado, MoedaCodigo } from "./tipos";

export type MoedaConversor = "AOA" | MoedaCodigo;
export type Intencao = "comprar" | "vender";

/** Comprar moeda estrangeira usa a venda; vender moeda estrangeira usa a compra. */
export function taxaDaIntencao(lado: Lado, intencao: Intencao): number | null {
  const taxa = intencao === "comprar" ? lado.venda : lado.compra;
  if (taxa == null || !Number.isFinite(taxa) || taxa <= 0) return null;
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
