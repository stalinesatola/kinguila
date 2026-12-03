import { boletimFresco } from "./frescura.js";
import { temAlgumValor } from "./motor.js";

/**
 * Lê a cache. Se tiver mais de uma hora, volta a pedir às fontes.
 * Se a rede falhar e já houver boletim, devolve o guardado.
 */
export async function garantirBoletim(deps) {
  const agora = deps.agora ?? Date.now();
  const guardado = await deps.ler();
  if (guardado && boletimFresco(guardado.verificadoEm, agora, deps.idadeMaximaMs)) {
    return { snapshot: guardado.snapshot, origem: "cache" };
  }

  let snapshot;
  try {
    snapshot = await deps.recolher(guardado?.snapshot ?? null, new Date(agora));
  } catch (error) {
    if (guardado) return { snapshot: guardado.snapshot, origem: "cache" };
    throw error;
  }

  if (!temAlgumValor(snapshot)) {
    if (guardado) return { snapshot: guardado.snapshot, origem: "cache" };
    throw new Error("sem taxas");
  }

  const impressao = deps.impressao(snapshot);
  await deps.gravar(snapshot, agora, impressao);
  if (!guardado || guardado.impressao !== impressao) {
    await deps.arquivar(snapshot, impressao);
  }
  return { snapshot, origem: "rede" };
}
