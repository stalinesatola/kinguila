export function arredondarTaxa(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export function parseNumeroObrigatorio(v: unknown, mensagem: string): number {
  const n = parseNumero(v);
  if (n == null) throw new Error(mensagem);
  return arredondarTaxa(n);
}

export function parseNumeroOpcional(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = parseNumero(v);
  if (n == null) return null;
  return arredondarTaxa(n);
}

function parseNumero(v: unknown): number | null {
  if (typeof v === "number") {
    return Number.isFinite(v) ? v : null;
  }
  if (typeof v !== "string") return null;
  let s = v.trim().replace(/\s+/g, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function normalizarDataAngo(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/);
  if (!m) return null;
  return `${m[1]}T${m[2]}+01:00`;
}
