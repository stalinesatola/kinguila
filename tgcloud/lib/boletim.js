import { boletimFresco, INTERVALO_FORCAR_MS } from "./frescura.js";
import { temAlgumValor } from "./motor.js";

/**
 * Lê a cache. Se tiver mais de uma hora, volta a pedir às fontes.
 * Com `forcar`, ignora essa hora mas não pede de novo se a última leitura tiver menos de um minuto.
 * Se a rede falhar e já houver boletim, devolve o guardado.
 */
export async function garantirBoletim(deps) {
  const agora = deps.agora ?? Date.now();
  const guardado = await deps.ler();
  const forcar = deps.forcar === true;
  if (guardado && forcar && boletimFresco(guardado.verificadoEm, agora, INTERVALO_FORCAR_MS)) {
    return { snapshot: guardado.snapshot, origem: "cache" };
  }
  if (guardado && !forcar && boletimFresco(guardado.verificadoEm, agora, deps.idadeMaximaMs)) {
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
