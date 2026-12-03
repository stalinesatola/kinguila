import { EndpointError } from "sdk";
import { taxasActuais } from "../lib/servico.js";

export default async function () {
  try {
    const { snapshot } = await taxasActuais();
    return snapshot;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "falha nas taxas");
    throw new EndpointError("Não foi possível obter as taxas.", { code: "TAXAS_INDISPONIVEIS" });
  }
}
