import { describe, expect, it } from "vitest";

import { formatMontanteAO, formatNumeroAO } from "../src/format";
import { guardarFonte, guardarVista, lerFonte, lerVista } from "../src/vista";

function memoria() {
  const dados = new Map<string, string>();
  return {
    getItem: (chave: string) => dados.get(chave) ?? null,
    setItem: (chave: string, valor: string) => {
      dados.set(chave, valor);
    },
  };
}

describe("vista guardada", () => {
  it("abre em Kinguila e ignora um valor desconhecido", () => {
    const caixa = memoria();
    expect(lerVista(caixa)).toBe("kinguila");
    expect(lerFonte(null)).toBe("kinguila");
    caixa.setItem("kinguila.vista", "outro");
    expect(lerVista(caixa)).toBe("kinguila");
  });

  it("recorda a última vista e a fonte do conversor", () => {
    const caixa = memoria();
    guardarVista(caixa, "casas");
    guardarFonte(caixa, "digital");
    expect(lerVista(caixa)).toBe("casas");
    expect(lerFonte(caixa)).toBe("digital");
    guardarVista(caixa, "conversor");
    expect(lerVista(caixa)).toBe("conversor");
  });
});

describe("formato do conversor", () => {
  it("usa pt-AO com dois decimais", () => {
    const limpo = (texto: string) => texto.replace(/[\u00a0\u202f]/g, " ");
    expect(limpo(formatNumeroAO(1000))).toBe("1 000,00");
    expect(limpo(formatNumeroAO(1205.164))).toBe("1 205,16");
    expect(limpo(formatMontanteAO(0.829, "USD"))).toBe("0,83 USD");
    expect(limpo(formatMontanteAO(1000, "AOA"))).toBe("1 000,00 Kz");
  });
});
