import { ORDEM_MERCADOS, type MercadoId, type Snapshot } from "./tipos";

export type HistoryLado = { compra: number | null; venda: number | null };

export type HistoryEntry = {
  em: string;
  mercados: Record<
    MercadoId,
    {
      dataFonte: string | null;
      USD: HistoryLado;
      EUR: HistoryLado;
    }
  >;
};

export type HistoryFile = {
  mes: string;
  entradas: HistoryEntry[];
};

export function mesLuanda(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Luanda",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const ano = parts.find((p) => p.type === "year")?.value;
  const mes = parts.find((p) => p.type === "month")?.value;
  if (!ano || !mes) throw new Error("não foi possível calcular o mês em Luanda");
  return `${ano}-${mes}`;
}

export function entradaDe(snapshot: Snapshot): HistoryEntry {
  const mercados = {} as HistoryEntry["mercados"];
  for (const id of ORDEM_MERCADOS) {
    const m = snapshot.mercados.find((item) => item.id === id);
    mercados[id] = {
      dataFonte: m?.dataFonte ?? null,
      USD: { compra: m?.moedas.USD.compra ?? null, venda: m?.moedas.USD.venda ?? null },
      EUR: { compra: m?.moedas.EUR.compra ?? null, venda: m?.moedas.EUR.venda ?? null },
    };
  }
  return { em: snapshot.actualizadoEm, mercados };
}

export function validarHistorico(doc: unknown, mes: string): HistoryFile {
  if (!doc || typeof doc !== "object") throw new Error("histórico inválido");
  const d = doc as Partial<HistoryFile>;
  if (d.mes !== mes || !Array.isArray(d.entradas)) throw new Error("histórico inválido");
  return { mes, entradas: d.entradas };
}

export function acrescentarHistorico(
  doc: HistoryFile | null,
  entrada: HistoryEntry,
  mes: string,
): { ficheiro: HistoryFile; acrescentado: boolean } {
  const base = doc && doc.mes === mes ? doc : { mes, entradas: [] };
  const ultima = base.entradas.at(-1);
  if (ultima && impressaoEntrada(ultima) === impressaoEntrada(entrada)) {
    return { ficheiro: base, acrescentado: false };
  }
  return { ficheiro: { mes, entradas: [...base.entradas, entrada] }, acrescentado: true };
}

function impressaoEntrada(entrada: HistoryEntry): string {
  return JSON.stringify(
    ORDEM_MERCADOS.map((id) => ({
      id,
      dataFonte: entrada.mercados[id]?.dataFonte ?? null,
      USD: {
        c: entrada.mercados[id]?.USD.compra ?? null,
        v: entrada.mercados[id]?.USD.venda ?? null,
      },
      EUR: {
        c: entrada.mercados[id]?.EUR.compra ?? null,
        v: entrada.mercados[id]?.EUR.venda ?? null,
      },
    })),
  );
}
