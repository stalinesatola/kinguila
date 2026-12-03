/** A cache do boletim vale uma hora. O Telegram Serverless não tem cron. */
export const IDADE_MAXIMA_MS = 60 * 60 * 1000;

export function boletimFresco(verificadoEm, agora, max = IDADE_MAXIMA_MS) {
  return typeof verificadoEm === "number" && Number.isFinite(verificadoEm) && agora - verificadoEm < max;
}
