const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"] as const;

export type EstadoBna = {
  tipo: "actual" | "atrasado";
  texto: string;
};

/** Data civil de hoje em Luanda, `YYYY-MM-DD`. */
export function diaLuanda(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Luanda",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

export function estadoBna(dataFonte: string | null | undefined, agora: Date = new Date()): EstadoBna {
  const data = dataCivil(dataFonte);
  const hoje = diaLuanda(agora);
  if (data && data >= hoje) {
    return { tipo: "actual", texto: `BNA actualizado (${formatar(data, true)})` };
  }
  if (data) {
    return { tipo: "atrasado", texto: `BNA ainda sem taxa de hoje — última de ${formatar(data, false)}` };
  }
  return { tipo: "atrasado", texto: "BNA ainda sem taxa de hoje" };
}

function dataCivil(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const encontrado = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor.trim());
  if (!encontrado) return null;
  const mes = Number(encontrado[2]);
  const dia = Number(encontrado[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return `${encontrado[1]}-${encontrado[2]}-${encontrado[3]}`;
}

function formatar(iso: string, comAno: boolean): string {
  const encontrado = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!encontrado) return iso;
  const dia = String(Number(encontrado[3]));
  const mes = MESES[Number(encontrado[2]) - 1];
  return comAno ? `${dia} ${mes} ${encontrado[1]}` : `${dia} ${mes}`;
}
