import spreadsJson from "../config/spreads.json" with { type: "json" };
import { httpComCorpo, mensagemErro } from "../shared/http";
import { montarSnapshot, impressaoTaxas, temAlgumValor, parseAngoCambio, parseBnaResposta } from "../shared/normalizar";
import { validarSpreads, estimarTaxa } from "../shared/spreads";

export {
  httpComCorpo,
  mensagemErro,
  montarSnapshot,
  impressaoTaxas,
  temAlgumValor,
  parseAngoCambio,
  parseBnaResposta,
  estimarTaxa,
};

export const SPREADS = validarSpreads(spreadsJson);
