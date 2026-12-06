import type { MercadoId } from "./tipos";

export type MercadoEstimado = Exclude<MercadoId, "bna">;

export type Margem = {
  compra: number;
  venda: number;
  calibradoEm?: string;
  ancoraVendaKz?: number;
  compraEstimada?: boolean;
  nota?: string;
};

export type Spreads = {
  calibradoEm: string;
  fonteCalibracao: string;
  casasDecimais: number;
  mercados: Record<MercadoEstimado, Margem>;
};

const MERCADOS: MercadoEstimado[] = ["kinguila", "bancos", "casas", "digital"];

export function validarSpreads(v: unknown): Spreads {
  if (!v || typeof v !== "object") throw new Error("configuração de margens inválida");
  const bruto = v as Partial<Spreads>;
  if (typeof bruto.calibradoEm !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(bruto.calibradoEm)) {
    throw new Error("data de calibração inválida");
  }
  if (typeof bruto.fonteCalibracao !== "string" || bruto.fonteCalibracao.trim() === "") {
    throw new Error("fonte de calibração em falta");
  }
  if (typeof bruto.casasDecimais !== "number" || !Number.isInteger(bruto.casasDecimais) || bruto.casasDecimais < 0 || bruto.casasDecimais > 6) {
    throw new Error("casas decimais inválidas");
  }
  if (!bruto.mercados || typeof bruto.mercados !== "object") throw new Error("margens em falta");
  const mercados = {} as Record<MercadoEstimado, Margem>;
  for (const id of MERCADOS) {
    const margem = bruto.mercados[id];
    if (!margem || !numeroMargem(margem.compra) || !numeroMargem(margem.venda)) {
      throw new Error(`margem inválida em ${id}`);
    }
    mercados[id] = {
      compra: margem.compra,
      venda: margem.venda,
      ...(typeof margem.calibradoEm === "string" ? { calibradoEm: margem.calibradoEm } : {}),
      ...(typeof margem.ancoraVendaKz === "number" ? { ancoraVendaKz: margem.ancoraVendaKz } : {}),
      ...(margem.compraEstimada === true ? { compraEstimada: true } : {}),
      ...(typeof margem.nota === "string" && margem.nota.trim() !== "" ? { nota: margem.nota.trim() } : {}),
    };
  }
  return {
    calibradoEm: bruto.calibradoEm,
    fonteCalibracao: bruto.fonteCalibracao.trim(),
    casasDecimais: bruto.casasDecimais,
    mercados,
  };
}

function numeroMargem(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > -0.5 && v < 5;
}

/** Metade para cima, no número de casas pedido. Positivo, como as taxas em kwanzas. */
export function estimarTaxa(base: number, margem: number, casas: number): number {
  const factor = 10 ** casas;
  return Math.round(base * (1 + margem) * factor) / factor;
}

export function textoMargem(margem: number): string {
  const pct = Math.round(margem * 10000) / 100;
  const texto = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 2 }).format(pct);
  return `${texto}%`;
}
