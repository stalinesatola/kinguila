import { isSnapshot, type Snapshot } from "../shared/tipos";

export type ViaTaxas = "telegram" | "ficheiro";

/**
 * JSON publicado no GitHub Pages pela ingestão (workflow "Ingestão de taxas").
 * O Mini App no Telegram Serverless traz no pacote o data/taxas.json do último
 * deploy de código; os commits de dados do bot não voltam a publicar o
 * Serverless, por isso essa cópia fica parada. Quando o endpoint do Telegram não
 * responde, usa-se a mais recente entre a cópia local e este ficheiro.
 */
export const TAXAS_PUBLICADAS = "https://stalinesatola.github.io/kinguila/data/taxas.json";

export async function carregarTaxas(opcoes: {
  baseUrl: string;
  signal?: AbortSignal;
  refresh?: boolean;
  chamar?: () => Promise<unknown>;
  publicadoUrl?: string;
}): Promise<{ snapshot: Snapshot; via: ViaTaxas }> {
  if (opcoes.chamar) {
    try {
      const dados = await opcoes.chamar();
      if (isSnapshot(dados)) return { snapshot: dados, via: "telegram" };
      if (opcoes.refresh) throw new Error("formato");
    } catch (error) {
      if (opcoes.refresh && !semEndpoint(error)) throw error instanceof Error ? error : new Error("falha");
      /* Fora do Telegram, ou se o endpoint falhar na abertura, o JSON publicado continua a servir. */
    }
  }

  const sufixo = opcoes.refresh ? "?refresh=1" : "";
  const local = opcoes.baseUrl + "data/taxas.json" + sufixo;
  const publicado = opcoes.publicadoUrl ?? TAXAS_PUBLICADAS;
  const candidatos =
    publicado === TAXAS_PUBLICADAS && opcoes.baseUrl.includes("stalinesatola.github.io")
      ? [local]
      : [local, publicado + sufixo];

  const lidos = await Promise.all(candidatos.map((url) => lerSnapshot(url, opcoes.signal)));
  const validos = lidos.filter((s): s is Snapshot => s !== null);
  if (validos.length === 0) throw new Error("http");
  const snapshot = validos.reduce((melhor, atual) => (instante(atual) > instante(melhor) ? atual : melhor));
  return { snapshot, via: "ficheiro" };
}

async function lerSnapshot(url: string, signal?: AbortSignal): Promise<Snapshot | null> {
  try {
    const resposta = await fetch(url, { cache: "no-store", signal });
    if (!resposta.ok) return null;
    const json: unknown = await resposta.json();
    return isSnapshot(json) ? json : null;
  } catch {
    return null;
  }
}

function instante(snapshot: Snapshot): number {
  const t = Date.parse(snapshot.actualizadoEm);
  return Number.isNaN(t) ? 0 : t;
}

function semEndpoint(error: unknown): boolean {
  const mensagem = error instanceof Error ? error.message : "";
  return mensagem === "sem-serverless" || /InitDataUnavailable|initData/i.test(mensagem);
}
