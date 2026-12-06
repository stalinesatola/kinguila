import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { acrescentarHistorico, entradaDe, mesLuanda, validarHistorico } from "../shared/historico";
import { mensagemErro } from "../shared/http";
import { montarSnapshot, temAlgumValor, type BnaQuote, type FonteAngo } from "../shared/normalizar";
import { validarSpreads } from "../shared/spreads";
import { isSnapshot, type MercadoSnapshot, type Snapshot } from "../shared/tipos";
import { obterAngo, obterBna, obterUnitransferHtml } from "./fontes";
import { aplicarCasaUnitransfer } from "../shared/unitransfer";

const ficheiroTaxas = path.join(process.cwd(), "data", "taxas.json");

function lerAnterior(ficheiro: string): Snapshot | null {
  if (!existsSync(ficheiro)) return null;
  try {
    const json: unknown = JSON.parse(readFileSync(ficheiro, "utf8"));
    return isSnapshot(json) ? json : null;
  } catch (error) {
    console.error(`Snapshot anterior ilegível, a ignorar: ${mensagemErro(error)}`);
    return null;
  }
}

function escreverJson(ficheiro: string, valor: unknown): void {
  mkdirSync(path.dirname(ficheiro), { recursive: true });
  writeFileSync(ficheiro, `${JSON.stringify(valor, null, 2)}\n`, "utf8");
}

function bnaCompleto(quotes: BnaQuote[]): boolean {
  const tem = (moeda: "USD" | "EUR" | "ZAR", tipo: "B" | "G") => quotes.some((q) => q.moeda === moeda && q.tipo === tipo);
  return (["USD", "EUR", "ZAR"] as const).every((moeda) => tem(moeda, "B") && tem(moeda, "G"));
}

function linha(m: MercadoSnapshot): string {
  const fmt = (n: number | null) => (n == null ? "—" : String(n));
  return [
    m.nome.padEnd(20, " "),
    `USD c ${fmt(m.moedas.USD.compra)} v ${fmt(m.moedas.USD.venda)}`,
    `EUR c ${fmt(m.moedas.EUR.compra)} v ${fmt(m.moedas.EUR.venda)}`,
    `ZAR c ${fmt(m.moedas.ZAR.compra)} v ${fmt(m.moedas.ZAR.venda)}`,
    m.desactualizado ? "DESACTUALIZADO" : `${m.origem} · ${m.fonte}`,
    m.dataFonte ?? "sem data",
  ].join(" | ");
}

async function main(): Promise<void> {
  const now = new Date();
  const anterior = lerAnterior(ficheiroTaxas);
  const spreads = validarSpreads(JSON.parse(readFileSync(path.join(process.cwd(), "config", "spreads.json"), "utf8")) as unknown);
  const bna = await obterBna();
  const quotes = bna.ok ? bna.quotes : [];
  let ango: FonteAngo | null = null;
  if (bnaCompleto(quotes)) {
    console.log("AngoCâmbio não consultada: o BNA devolveu USD, EUR e ZAR, compra e venda.");
  } else {
    ango = await obterAngo();
  }
  const estimado = montarSnapshot({ now, anterior, bna, ango, spreads });
  const htmlUnitransfer = await obterUnitransferHtml();
  const snapshot = aplicarCasaUnitransfer(estimado, htmlUnitransfer, now.toISOString());
  const casa = snapshot.mercados.find((m) => m.id === "casas");
  console.log(casa?.origem === "unitransfer" ? "Unitransfer: taxas da casa de câmbio actualizadas." : "Unitransfer indisponível: a casa de câmbio fica na estimativa.");

  if (!temAlgumValor(snapshot) && !anterior) {
    throw new Error("sem taxas e sem snapshot anterior; ficheiros não alterados");
  }

  escreverJson(ficheiroTaxas, snapshot);

  const mes = mesLuanda(now);
  const ficheiroHist = path.join(process.cwd(), "data", "historico", `${mes}.json`);
  let acrescentado = false;
  if (temAlgumValor(snapshot)) {
    try {
      const doc = existsSync(ficheiroHist)
        ? validarHistorico(JSON.parse(readFileSync(ficheiroHist, "utf8")) as unknown, mes)
        : null;
      const resultado = acrescentarHistorico(doc, entradaDe(snapshot), mes);
      acrescentado = resultado.acrescentado;
      if (acrescentado) escreverJson(ficheiroHist, resultado.ficheiro);
    } catch (error) {
      console.error(`Histórico não actualizado: ${mensagemErro(error)}`);
    }
  }

  console.log(`Kinguila ${snapshot.actualizadoEm} fuso ${snapshot.fuso}`);
  for (const m of snapshot.mercados) console.log(linha(m));
  if (snapshot.erros.length) {
    for (const e of snapshot.erros) console.log(`erro ${e.fonte}: ${e.mensagem}`);
  }
  console.log(acrescentado ? `Histórico: nova entrada em ${mes}` : "Histórico: valores iguais, sem nova entrada");
}

main().catch((error: unknown) => {
  console.error(mensagemErro(error));
  process.exitCode = 1;
});
