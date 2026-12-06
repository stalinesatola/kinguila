import { mensagemErro, httpComCorpo } from "../shared/http";
import { parseAngoCambio, parseBnaResposta, type BnaQuote, type FonteAngo, type FonteBna } from "../shared/normalizar";
import { UNITRANSFER_URL } from "../shared/unitransfer";

export const USER_AGENT =
  "Kinguila/0.1 (+https://github.com/stalinesatola/kinguila; https://t.me/kinguilabot)";

const TIMEOUT_MS = 15_000;
const PAUSA_BNA_MS = 400;

const BNA_BASE = "https://www.bna.ao/service/rest/taxas/get/taxa/referencia";
const ANGO_URL =
  "https://backend.rokesanteiro.com/api/todosanunciostaxabnabcccparaleloaprovados?include=true";

/**
 * O REST do BNA devolve um par (moeda + compra ou venda) por pedido.
 * Cada corrida faz seis pedidos sequenciais (USD, EUR e ZAR), sem repetições.
 * A AngoCâmbio só é chamada se faltar algum desses pares.
 */
const PARES_BNA = [
  ["usd", "b"],
  ["usd", "g"],
  ["eur", "b"],
  ["eur", "g"],
  ["zar", "b"],
  ["zar", "g"],
] as const;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function getJson(url: string): Promise<{ status: number; body: unknown }> {
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
      redirect: "follow",
    });
  } catch (error) {
    const nome = error instanceof Error ? error.name : "";
    if (nome === "TimeoutError" || nome === "AbortError") {
      throw new Error("tempo esgotado", { cause: error });
    }
    throw new Error("falha de rede", { cause: error });
  }

  const text = await response.text();
  if (!httpComCorpo(response.status)) throw new Error(`HTTP ${response.status}`);
  try {
    return { status: response.status, body: JSON.parse(text) as unknown };
  } catch {
    throw new Error(`HTTP ${response.status}, resposta não é JSON`);
  }
}

export async function obterAngo(): Promise<FonteAngo> {
  try {
    const { status, body } = await getJson(ANGO_URL);
    const parsed = parseAngoCambio(body);
    console.log(`AngoCâmbio HTTP ${status}`);
    return { ok: true, cartas: parsed.cartas, avisos: parsed.avisos };
  } catch (error) {
    const mensagem = mensagemErro(error);
    console.error(`AngoCâmbio falhou: ${mensagem}`);
    return { ok: false, mensagem };
  }
}

export async function obterBna(): Promise<FonteBna> {
  const quotes: BnaQuote[] = [];
  const avisos: string[] = [];

  for (let i = 0; i < PARES_BNA.length; i += 1) {
    if (i > 0) await sleep(PAUSA_BNA_MS);
    const [moeda, tipo] = PARES_BNA[i];
    const url = `${BNA_BASE}?moeda=${moeda}&tipocambio=${tipo}`;
    try {
      const { status, body } = await getJson(url);
      const quote = parseBnaResposta(body);
      if (quote.moeda !== moeda.toUpperCase() || quote.tipo !== tipo.toUpperCase()) {
        throw new Error(`par inesperado ${quote.moeda} ${quote.tipo}`);
      }
      quotes.push(quote);
      const lado = quote.tipo === "B" ? "venda" : "compra";
      console.log(`BNA ${quote.moeda} ${lado} ${quote.taxa} (${quote.data ?? "sem data"}) HTTP ${status}`);
    } catch (error) {
      const mensagem = `${moeda}/${tipo}: ${mensagemErro(error)}`;
      avisos.push(mensagem);
      console.error(`BNA falhou ${mensagem}`);
    }
  }

  if (quotes.length === 0) {
    return { ok: false, mensagem: avisos.join("; ") || "BNA sem resposta" };
  }
  return { ok: true, quotes, avisos };
}

export async function obterUnitransferHtml(): Promise<string | null> {
  try {
    const { body } = await getText(UNITRANSFER_URL);
    return body;
  } catch (error) {
    console.error(`Unitransfer falhou: ${mensagemErro(error)}`);
    return null;
  }
}

async function getText(url: string): Promise<{ status: number; body: string }> {
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "text/html", "User-Agent": USER_AGENT },
      redirect: "follow",
    });
  } catch (error) {
    const nome = error instanceof Error ? error.name : "";
    if (nome === "TimeoutError" || nome === "AbortError") throw new Error("tempo esgotado", { cause: error });
    throw new Error("falha de rede", { cause: error });
  }
  const body = await response.text();
  if (!httpComCorpo(response.status)) throw new Error(`HTTP ${response.status}`);
  return { status: response.status, body };
}
