import {
  SPREADS,
  aplicarCasaUnitransfer,
  httpComCorpo,
  mensagemErro,
  montarSnapshot,
  parseAngoCambio,
  parseBnaResposta,
} from "./motor.js";

export const USER_AGENT =
  "Kinguila/0.1 (+https://github.com/stalinesatola/kinguila; https://t.me/kinguilabot)";

const TIMEOUT_MS = 15_000;
const BNA_BASE = "https://www.bna.ao/service/rest/taxas/get/taxa/referencia";
const ANGO_URL =
  "https://backend.rokesanteiro.com/api/todosanunciostaxabnabcccparaleloaprovados?include=true";
const UNITRANSFER_URL = "https://www.unitransfer.co.ao/pt/";
const PARES = [
  ["usd", "b"],
  ["usd", "g"],
  ["eur", "b"],
  ["eur", "g"],
  ["zar", "b"],
  ["zar", "g"],
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(fetchImpl, url) {
  let response;
  try {
    response = await fetchImpl(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    });
  } catch (error) {
    const nome = error instanceof Error ? error.name : "";
    if (nome === "TimeoutError" || nome === "AbortError") throw new Error("tempo esgotado", { cause: error });
    throw new Error("falha de rede", { cause: error });
  }
  const text = await response.text();
  if (!httpComCorpo(response.status)) throw new Error(`HTTP ${response.status}`);
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    throw new Error(`HTTP ${response.status}, resposta não é JSON`);
  }
}

function completo(quotes) {
  const tem = (moeda, tipo) => quotes.some((q) => q.moeda === moeda && q.tipo === tipo);
  return ["USD", "EUR", "ZAR"].every((moeda) => tem(moeda, "B") && tem(moeda, "G"));
}

async function obterBna(fetchImpl, pausaMs) {
  const quotes = [];
  const avisos = [];
  for (let i = 0; i < PARES.length; i += 1) {
    if (i > 0 && pausaMs > 0) await sleep(pausaMs);
    const [moeda, tipo] = PARES[i];
    try {
      const { body } = await getJson(fetchImpl, `${BNA_BASE}?moeda=${moeda}&tipocambio=${tipo}`);
      const quote = parseBnaResposta(body);
      if (quote.moeda !== moeda.toUpperCase() || quote.tipo !== tipo.toUpperCase()) {
        throw new Error(`par inesperado ${quote.moeda} ${quote.tipo}`);
      }
      quotes.push(quote);
    } catch (error) {
      avisos.push(`${moeda}/${tipo}: ${mensagemErro(error)}`);
    }
  }
  if (quotes.length === 0) return { ok: false, mensagem: avisos.join("; ") || "BNA sem resposta" };
  return { ok: true, quotes, avisos };
}

async function obterAngo(fetchImpl) {
  try {
    const { body } = await getJson(fetchImpl, ANGO_URL);
    const parsed = parseAngoCambio(body);
    return { ok: true, cartas: parsed.cartas, avisos: parsed.avisos };
  } catch (error) {
    return { ok: false, mensagem: mensagemErro(error) };
  }
}

async function obterUnitransfer(fetchImpl) {
  try {
    const response = await fetchImpl(UNITRANSFER_URL, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "text/html", "User-Agent": USER_AGENT },
    });
    if (!httpComCorpo(response.status)) return null;
    return await response.text();
  } catch {
    return null;
  }
}

/** BNA primeiro. AngoCâmbio só se faltar algum par. Unitransfer substitui a casa de câmbio quando a leitura é válida. */
export async function recolher(fetchImpl, anterior, agora = new Date(), opcoes = {}) {
  const pausaMs = opcoes.pausaMs ?? 400;
  const bna = await obterBna(fetchImpl, pausaMs);
  const quotes = bna.ok ? bna.quotes : [];
  const ango = completo(quotes) ? null : await obterAngo(fetchImpl);
  const estimado = montarSnapshot({ now: agora, anterior, bna, ango, spreads: SPREADS });
  const html = await obterUnitransfer(fetchImpl);
  return aplicarCasaUnitransfer(estimado, html, agora.toISOString());
}
