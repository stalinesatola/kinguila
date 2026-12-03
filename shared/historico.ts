import { MOEDAS, ORDEM_MERCADOS, type MercadoId, type MoedaCodigo, type Snapshot } from "./tipos";

export type HistoryLado = { compra: number | null; venda: number | null };

export type HistoryEntry = {
  em: string;
  mercados: Record<
    MercadoId,
    {
      dataFonte: string | null;
      moedas: Record<MoedaCodigo, HistoryLado>;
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
      moedas: Object.fromEntries(
        MOEDAS.map((codigo) => [
          codigo,
          { compra: m?.moedas[codigo].compra ?? null, venda: m?.moedas[codigo].venda ?? null },
        ]),
      ) as Record<MoedaCodigo, HistoryLado>,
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
      moedas: Object.fromEntries(
        MOEDAS.map((codigo) => [
          codigo,
          {
            c: entrada.mercados[id]?.moedas?.[codigo]?.compra ?? null,
            v: entrada.mercados[id]?.moedas?.[codigo]?.venda ?? null,
          },
        ]),
      ),
    })),
  );
}
