import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { converter, taxaDoLado, taxaDoSentido } from "../shared/converter";
import { isSnapshot, MOEDAS, type MercadoId } from "../shared/tipos";
import { formatResultado, formatTaxa } from "../src/format";

const FONTES: MercadoId[] = ["bna", "kinguila", "bancos", "casas", "digital"];

function boletim() {
  const bruto = JSON.parse(readFileSync(new URL("../data/taxas.json", import.meta.url), "utf8")) as unknown;
  if (!isSnapshot(bruto)) throw new Error("data/taxas.json inválido");
  return bruto;
}

describe("conversor usa a mesma taxa do cartão", () => {
  it("em todas as fontes, moedas e sentidos, a taxa e o texto coincidem com a célula", () => {
    const snapshot = boletim();
    expect(snapshot.mercados.map((m) => m.id)).toEqual(expect.arrayContaining(FONTES));

    for (const id of FONTES) {
      const mercado = snapshot.mercados.find((m) => m.id === id);
      expect(mercado, id).toBeTruthy();
      if (!mercado) continue;
      for (const moeda of MOEDAS) {
        for (const kwanzaParaMoeda of [true, false]) {
          const lado = kwanzaParaMoeda ? "venda" : "compra";
          const celula = taxaDoLado(mercado.moedas[moeda], lado);
          const usada = taxaDoSentido(mercado.moedas[moeda], kwanzaParaMoeda);
          expect(usada, `${id} ${moeda} ${lado}`).toBe(celula);
          expect(formatTaxa(usada)).toBe(formatTaxa(celula));
          if (usada == null || usada <= 0) continue;
          if (kwanzaParaMoeda) {
            const resultado = converter(100_000, "AOA", moeda, usada);
            expect(resultado).toBe(100_000 / usada);
            expect(formatResultado(resultado ?? NaN, moeda)).toBe(formatResultado(100_000 / usada, moeda));
          } else {
            expect(converter(1, moeda, "AOA", usada)).toBe(usada);
            expect(formatResultado(usada, "AOA")).toBe(`${formatTaxa(usada)} Kz`);
          }
        }
      }
    }
  });

  it("não arredonda a taxa antes de multiplicar", () => {
    const lado = { compra: 59.998, venda: 72.129 };
    expect(formatTaxa(taxaDoLado(lado, "compra"))).toBe("60,00");
    expect(taxaDoSentido(lado, false)).toBe(59.998);
    expect(converter(1, "ZAR", "AOA", taxaDoSentido(lado, false) ?? 0)).toBe(59.998);
    expect(formatResultado(59.998, "AOA")).toBe("60,00 Kz");
  });
});
