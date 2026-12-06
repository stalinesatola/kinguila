import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { montarSnapshot, parseBnaResposta, type BnaQuote } from "../shared/normalizar";
import { validarSpreads } from "../shared/spreads";
import { aplicarCasaUnitransfer, parseUnitransferHtml } from "../shared/unitransfer";

const html = readFileSync(new URL("./fixtures/unitransfer.html", import.meta.url), "utf8");
const spreads = validarSpreads(
  JSON.parse(readFileSync(new URL("../config/spreads.json", import.meta.url), "utf8")) as unknown,
);

function quotesBna(): BnaQuote[] {
  return ["bna-usd-venda.json", "bna-usd-compra.json", "bna-eur-venda.json", "bna-eur-compra.json", "bna-zar-venda.json", "bna-zar-compra.json"].map(
    (nome) => JSON.parse(readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), "utf8")) as unknown,
  ).map((corpo) => parseBnaResposta(corpo));
}

function estimado() {
  return montarSnapshot({
    now: new Date("2026-12-06T16:00:00.000Z"),
    anterior: null,
    bna: { ok: true, quotes: quotesBna(), avisos: [] },
    ango: null,
    spreads,
  });
}

describe("Unitransfer", () => {
  it("lê compra no letreiro COMPRA e venda no letreiro VENDA", () => {
    const taxas = parseUnitransferHtml(html);
    expect(taxas).toEqual({
      USD: { compra: 1000, venda: 1160 },
      EUR: { compra: 1160, venda: 1355 },
      ZAR: { compra: 53, venda: 70 },
    });
  });

  it("substitui a estimativa da casa de câmbio quando a leitura é válida", () => {
    const snap = aplicarCasaUnitransfer(estimado(), html, "2026-12-06T16:20:00.000Z");
    const casa = snap.mercados.find((m) => m.id === "casas");
    expect(casa?.origem).toBe("unitransfer");
    expect(casa?.estimativa).toBe(false);
    expect(casa?.fonte).toBe("Unitransfer");
    expect(casa?.fonteUrl).toBe("https://www.unitransfer.co.ao/");
    expect(casa?.detalhe).toBe("Unitransfer");
    expect(casa?.notas).toEqual([]);
    expect(casa?.dataFonte).toBe("2026-12-06T16:20:00.000Z");
    expect(casa?.moedas.EUR).toEqual({ compra: 1160, venda: 1355 });
    expect(snap.mercados.find((m) => m.id === "kinguila")?.estimativa).toBe(true);
  });

  it("mantém a estimativa se o HTML não tiver os letreiros", () => {
    const base = estimado();
    const snap = aplicarCasaUnitransfer(base, "<html>sem taxas</html>", "2026-12-06T16:20:00.000Z");
    expect(snap.mercados.find((m) => m.id === "casas")?.origem).toBe("estimativa");
    expect(snap.mercados.find((m) => m.id === "casas")?.notas.join(" ")).toMatch(/Estimativa/);
  });

  it("rejeita venda abaixo da compra e valores fora do intervalo do BNA", () => {
    const trocado = html.replace('id="marquee-buy"', 'id="tmp"').replace('id="marquee-sell"', 'id="marquee-buy"').replace('id="tmp"', 'id="marquee-sell"');
    expect(parseUnitransferHtml(trocado)?.USD).toEqual({ compra: 1160, venda: 1000 });
    const base = estimado();
    expect(aplicarCasaUnitransfer(base, trocado, "2026-12-06T16:20:00.000Z").mercados.find((m) => m.id === "casas")?.origem).toBe("estimativa");

    const absurdo = html.replace("1 USD = 1,160.000 AOA", "1 USD = 50,000.000 AOA");
    expect(aplicarCasaUnitransfer(base, absurdo, "2026-12-06T16:20:00.000Z").mercados.find((m) => m.id === "casas")?.origem).toBe("estimativa");
  });
});
