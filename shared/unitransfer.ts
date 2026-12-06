import { MOEDAS, type Lado, type MercadoSnapshot, type MoedaCodigo, type Snapshot } from "./tipos";

export const UNITRANSFER_URL = "https://www.unitransfer.co.ao/pt/";
export const UNITRANSFER_PAGINA = "https://www.unitransfer.co.ao/";

/** Abaixo disto ou acima disto vezes a taxa BNA, a leitura é rejeitada. */
const MIN_VS_BNA = 0.5;
const MAX_VS_BNA = 3;

/**
 * A página tem dois letreiros: #marquee-buy com o título COMPRA e
 * #marquee-sell com o título VENDA. O número é «1 USD = 1,000.000 AOA»:
 * a vírgula é milhar e o ponto é decimal.
 */
export function parseUnitransferHtml(html: string): Record<MoedaCodigo, Lado> | null {
  if (!html || !html.includes("marquee-buy") || !html.includes("marquee-sell")) return null;
  const compra = lerBloco(html, "marquee-buy");
  const venda = lerBloco(html, "marquee-sell");
  if (!compra || !venda) return null;
  const moedas = {} as Record<MoedaCodigo, Lado>;
  for (const codigo of MOEDAS) {
    const c = compra[codigo];
    const v = venda[codigo];
    if (c == null || v == null) return null;
    moedas[codigo] = { compra: c, venda: v };
  }
  return moedas;
}

export function casaUnitransferValida(
  taxas: Record<MoedaCodigo, Lado>,
  bna: Record<MoedaCodigo, Lado> | undefined,
): boolean {
  for (const codigo of MOEDAS) {
    const lado = taxas[codigo];
    if (lado.compra == null || lado.venda == null) return false;
    if (lado.venda < lado.compra) return false;
    const referencia = bna?.[codigo];
    if (!plausivel(lado.compra, referencia?.compra ?? referencia?.venda ?? null)) return false;
    if (!plausivel(lado.venda, referencia?.venda ?? referencia?.compra ?? null)) return false;
  }
  return true;
}

export function aplicarCasaUnitransfer(snapshot: Snapshot, html: string | null, lidoEm: string): Snapshot {
  if (!html) return snapshot;
  const taxas = parseUnitransferHtml(html);
  const bna = snapshot.mercados.find((m) => m.id === "bna");
  if (!taxas || !casaUnitransferValida(taxas, bna?.moedas)) return snapshot;
  return {
    ...snapshot,
    mercados: snapshot.mercados.map((mercado) => (mercado.id === "casas" ? cartaUnitransfer(taxas, lidoEm) : mercado)),
  };
}

function cartaUnitransfer(taxas: Record<MoedaCodigo, Lado>, lidoEm: string): MercadoSnapshot {
  return {
    id: "casas",
    nome: "Casa de câmbio",
    detalhe: "Unitransfer",
    fonte: "Unitransfer",
    fonteUrl: UNITRANSFER_PAGINA,
    origem: "unitransfer",
    estimativa: false,
    dataFonte: lidoEm,
    moedas: {
      USD: { ...taxas.USD },
      EUR: { ...taxas.EUR },
      ZAR: { ...taxas.ZAR },
    },
    desactualizado: false,
    notas: [],
    aviso: null,
  };
}

function lerBloco(html: string, id: string): Partial<Record<MoedaCodigo, number>> | null {
  const re = new RegExp(`id="${id}"[\\s\\S]*?<ul>([\\s\\S]*?)</ul>`, "i");
  const bloco = re.exec(html)?.[1];
  if (!bloco) return null;
  const taxas: Partial<Record<MoedaCodigo, number>> = {};
  const linha = /1\s+(USD|EUR|ZAR)\s*=\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*AOA/gi;
  for (const encontrado of bloco.matchAll(linha)) {
    const codigo = encontrado[1].toUpperCase() as MoedaCodigo;
    const valor = numeroUnitransfer(encontrado[2]);
    if (valor == null) return null;
    taxas[codigo] = valor;
  }
  return taxas;
}

function numeroUnitransfer(raw: string): number | null {
  const s = raw.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function plausivel(taxa: number, bna: number | null): boolean {
  if (bna == null || !Number.isFinite(bna) || bna <= 0) return false;
  return taxa >= bna * MIN_VS_BNA && taxa <= bna * MAX_VS_BNA;
}
