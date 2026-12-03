import { isSnapshot, type Snapshot } from "../shared/tipos";

export type ViaTaxas = "telegram" | "ficheiro";

export async function carregarTaxas(opcoes: {
  baseUrl: string;
  signal?: AbortSignal;
  chamar?: () => Promise<unknown>;
}): Promise<{ snapshot: Snapshot; via: ViaTaxas }> {
  if (opcoes.chamar) {
    try {
      const dados = await opcoes.chamar();
      if (isSnapshot(dados)) return { snapshot: dados, via: "telegram" };
    } catch {
      /* O JSON estático do Pages continua a servir fora do Telegram ou se o endpoint falhar. */
    }
  }

  const resposta = await fetch(`${opcoes.baseUrl}data/taxas.json`, {
    cache: "no-cache",
    signal: opcoes.signal,
  });
  if (!resposta.ok) throw new Error("http");
  const json: unknown = await resposta.json();
  if (!isSnapshot(json)) throw new Error("formato");
  return { snapshot: json, via: "ficheiro" };
}
