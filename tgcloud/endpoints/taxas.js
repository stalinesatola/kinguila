import { EndpointError } from "sdk";
import { pedidoDeRefresh } from "../lib/frescura.js";
import { taxasActuais } from "../lib/servico.js";

export default async function (input) {
  try {
    const { snapshot } = await taxasActuais({ refrescar: pedidoDeRefresh(input) });
    return snapshot;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "falha nas taxas");
    throw new EndpointError("Não foi possível obter as taxas.", { code: "TAXAS_INDISPONIVEIS" });
  }
}
