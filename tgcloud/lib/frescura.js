/** A cache do boletim vale uma hora. O Telegram Serverless não tem cron. */
export const IDADE_MAXIMA_MS = 60 * 60 * 1000;

/** Um pedido manual não volta às fontes mais do que uma vez por minuto. */
export const INTERVALO_FORCAR_MS = 60 * 1000;

export function boletimFresco(verificadoEm, agora, max = IDADE_MAXIMA_MS) {
  return typeof verificadoEm === "number" && Number.isFinite(verificadoEm) && agora - verificadoEm < max;
}

/** O Mini App envia `{ refresh: 1 }`, o equivalente ao `?refresh=1` no corpo do endpoint. */
export function pedidoDeRefresh(input) {
  if (!input || typeof input !== "object") return false;
  const valor = input.refresh;
  return valor === 1 || valor === "1" || valor === true;
}
