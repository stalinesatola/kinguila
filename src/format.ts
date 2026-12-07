const taxa = new Intl.NumberFormat("pt-PT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const kzInteiro = new Intl.NumberFormat("pt-PT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dataLonga = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  dateStyle: "long",
});

const dataHoraLuanda = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Africa/Luanda",
  dateStyle: "long",
  timeStyle: "short",
});

/** Dois decimais no ecrã. O JSON guarda a precisão completa. */
export function formatTaxa(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return taxa.format(value);
}

export function formatKz(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${formatTaxa(value)} Kz`;
}

export function formatResultado(value: number, unidade: "AOA" | "USD" | "EUR" | "ZAR"): string {
  if (unidade === "AOA") return `${kzInteiro.format(value)} Kz`;
  return `${taxa.format(value)} ${unidade}`;
}

const numeroAO = new Intl.NumberFormat("pt-AO", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Conversor: dois decimais no padrão de Angola. */
export function formatNumeroAO(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return numeroAO.format(value);
}

export function formatMontanteAO(value: number, unidade: "AOA" | "USD" | "EUR" | "ZAR"): string {
  const texto = formatNumeroAO(value);
  return unidade === "AOA" ? `${texto} Kz` : `${texto} ${unidade}`;
}

export function formatDelta(atual: number | null, anterior: number | null | undefined): string | null {
  if (atual == null || anterior == null || !Number.isFinite(atual) || !Number.isFinite(anterior)) return null;
  const diff = atual - anterior;
  if (Math.abs(diff) < 0.0001) return null;
  const sinal = diff > 0 ? "+" : "−";
  return `${sinal}${taxa.format(Math.abs(diff))}`;
}

export function formatQuando(iso: string): string {
  const soData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (soData) {
    const data = new Date(Date.UTC(Number(soData[1]), Number(soData[2]) - 1, Number(soData[3])));
    return dataLonga.format(data);
  }
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  return dataHoraLuanda.format(data);
}
