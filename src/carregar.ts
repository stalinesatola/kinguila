import { isSnapshot, type Snapshot } from "../shared/tipos";

export type ViaTaxas = "telegram" | "ficheiro";

export async function carregarTaxas(opcoes: {
  baseUrl: string;
  signal?: AbortSignal;
  refresh?: boolean;
  chamar?: () => Promise<unknown>;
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

  const endereco = opcoes.refresh
    ? `${opcoes.baseUrl}data/taxas.json?refresh=1`
    : `${opcoes.baseUrl}data/taxas.json`;
  const resposta = await fetch(endereco, {
    cache: "no-store",
    signal: opcoes.signal,
  });
  if (!resposta.ok) throw new Error("http");
  const json: unknown = await resposta.json();
  if (!isSnapshot(json)) throw new Error("formato");
  return { snapshot: json, via: "ficheiro" };
}

function semEndpoint(error: unknown): boolean {
  const mensagem = error instanceof Error ? error.message : "";
  return mensagem === "sem-serverless" || /InitDataUnavailable|initData/i.test(mensagem);
}
