import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { converter, parseMontante, taxaDaIntencao } from "../shared/converter";
import { acrescentarHistorico, entradaDe, mesLuanda, validarHistorico } from "../shared/historico";
import { httpComCorpo } from "../shared/http";
import {
  montarSnapshot,
  parseAngoCambio,
  parseBnaResposta,
  type BnaQuote,
  type FonteAngo,
  type FonteBna,
} from "../shared/normalizar";
import { estimarTaxa, validarSpreads, type Spreads } from "../shared/spreads";
import type { Snapshot } from "../shared/tipos";

function fixture(nome: string): unknown {
  return JSON.parse(readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), "utf8")) as unknown;
}

function quotesBna(): BnaQuote[] {
  return [
    parseBnaResposta(fixture("bna-usd-venda.json")),
    parseBnaResposta(fixture("bna-usd-compra.json")),
    parseBnaResposta(fixture("bna-eur-venda.json")),
    parseBnaResposta(fixture("bna-eur-compra.json")),
    parseBnaResposta(fixture("bna-zar-venda.json")),
    parseBnaResposta(fixture("bna-zar-compra.json")),
  ];
}

function angoOk(): FonteAngo {
  const parsed = parseAngoCambio(fixture("angocambio.json"));
  return { ok: true, cartas: parsed.cartas, avisos: parsed.avisos };
}

function bnaOk(quotes = quotesBna(), avisos: string[] = []): FonteBna {
  return { ok: true, quotes, avisos };
}

const AGORA = new Date("2026-12-03T14:40:00.000Z");
const spreads: Spreads = validarSpreads(
  JSON.parse(readFileSync(new URL("../config/spreads.json", import.meta.url), "utf8")) as unknown,
);

function snapshotCheio(): Snapshot {
  return montarSnapshot({ now: AGORA, anterior: null, bna: bnaOk(), ango: null, spreads });
}

describe("BNA", () => {
  it("lê as respostas gravadas de USD e EUR", () => {
    const quotes = quotesBna();
    expect(quotes.map((q) => [q.moeda, q.tipo, q.taxa, q.data])).toEqual([
      ["USD", "B", 913, "2026-12-03"],
      ["USD", "G", 913, "2026-12-03"],
      ["EUR", "B", 988.6877, "2026-12-03"],
      ["EUR", "G", 988.6877, "2026-12-03"],
      ["ZAR", "B", 52.5428, "2026-12-03"],
      ["ZAR", "G", 52.5428, "2026-12-03"],
    ]);
  });

  it("recusa respostas sem taxa", () => {
    expect(() => parseBnaResposta({ success: false, genericResponse: [] })).toThrow(/insucesso/);
    expect(() => parseBnaResposta({ success: true, genericResponse: [] })).toThrow(/sem taxa/);
    expect(() =>
      parseBnaResposta({
        success: true,
        genericResponse: [{ taxa: "x", tipoCambio: "B", codigoMoeda: "USD", data: "2026-12-03" }],
      }),
    ).toThrow(/taxa inválida/);
  });

  it("infere compra ou venda pela descrição quando o tipo vem vazio", () => {
    const quote = parseBnaResposta({
      success: true,
      genericResponse: [
        {
          taxa: "913,5",
          tipoCambio: "",
          descricaoTipoCambio: "Taxa de referência - VENDA",
          codigoMoeda: "usd",
          data: "2026-12-03",
        },
      ],
    });
    expect(quote).toMatchObject({ moeda: "USD", tipo: "B", taxa: 913.5, data: "2026-12-03" });
  });
});

describe("AngoCâmbio", () => {
  it("separa os quatro cartões da resposta gravada", () => {
    const { cartas, avisos } = parseAngoCambio(fixture("angocambio.json"));
    expect(avisos).toEqual([]);
    expect(cartas.kinguila?.dataFonte).toBe("2026-12-02T18:00:10+01:00");
    expect(cartas.kinguila?.moedas.USD.venda).toBeCloseTo(1205.16, 2);
    expect(cartas.kinguila?.moedas.USD.compra).toBeCloseTo(1002.474, 3);
    expect(cartas.kinguila?.moedas.EUR.venda).toBeCloseTo(1344.933, 3);
    expect(cartas.kinguila?.moedas.EUR.compra).toBeCloseTo(1118.74, 3);
    expect(cartas.bna?.moedas.EUR.venda).toBeCloseTo(1018.889, 3);
    expect(cartas.bna?.moedas.EUR.anteriorVenda).toBeCloseTo(1025.713, 3);
    expect(cartas.bancos?.moedas.USD.venda).toBeCloseTo(940.39, 2);
    expect(cartas.bancos?.moedas.USD.compra).toBeCloseTo(915.739, 3);
    expect(cartas.casas?.moedas.EUR.compra).toBeCloseTo(1055.569, 3);
    expect(cartas.casas?.moedas.USD.venda).toBeCloseTo(1113.86, 2);
  });

  it("mantém os outros cartões quando um bloco falta", () => {
    const body = fixture("angocambio.json") as Record<string, unknown>;
    delete body.taxaParalelo;
    const { cartas, avisos } = parseAngoCambio(body);
    expect(cartas.kinguila).toBeUndefined();
    expect(cartas.bancos?.moedas.USD.venda).toBeCloseTo(940.39, 2);
    expect(avisos.join(" ")).toMatch(/kinguila/i);
  });

  it("recusa um corpo que não é objecto", () => {
    expect(() => parseAngoCambio([])).toThrow(/inválida/);
    expect(() => parseAngoCambio(null)).toThrow(/inválida/);
  });
});

describe("margens calibradas", () => {
  it("reproduz o boletim da AngoCâmbio a partir do BNA que ela própria publicou", () => {
    const { cartas } = parseAngoCambio(fixture("angocambio.json"));
    const bna = cartas.bna;
    if (!bna) throw new Error("taxa BNA em falta na amostra");
    for (const id of ["bancos", "casas", "kinguila"] as const) {
      const carta = cartas[id];
      if (!carta) throw new Error(id);
      for (const moeda of ["USD", "EUR"] as const) {
        for (const lado of ["compra", "venda"] as const) {
          const baseLado = bna.moedas[moeda];
          const espLado = carta.moedas[moeda];
          if (!baseLado || !espLado) throw new Error(`${id} ${moeda}`);
          const base = baseLado[lado];
          const esperado = espLado[lado];
          if (base == null || esperado == null) throw new Error(`${id} ${moeda} ${lado}`);
          const estimado = estimarTaxa(base, spreads.mercados[id][lado], spreads.casasDecimais);
          expect(Math.abs(estimado - esperado), `${id} ${moeda} ${lado}`).toBeLessThanOrEqual(0.001);
        }
      }
    }
  });
});

describe("snapshot", () => {
  it("estima os outros cartões a partir do REST oficial e ignora a AngoCâmbio se ela vier junto", () => {
    const snap = montarSnapshot({ now: AGORA, anterior: null, bna: bnaOk(), ango: angoOk(), spreads });
    expect(snap.mercados.map((m) => m.id)).toEqual(["bna", "kinguila", "bancos", "casas", "digital"]);
    expect(snap.metodo).toBe("bna");
    const bna = snap.mercados[0];
    expect(bna.moedas.USD.compra).toBe(913);
    expect(bna.moedas.EUR.venda).toBeCloseTo(988.6877, 4);
    expect(bna.origem).toBe("bna");
    expect(bna.estimativa).toBe(false);
    expect(bna.fonte).toBe("Banco Nacional de Angola");
    expect(bna.dataFonte).toBe("2026-12-03");

    const king = snap.mercados[1];
    expect(king.origem).toBe("estimativa");
    expect(king.estimativa).toBe(true);
    expect(king.fonte).toBe("Estimativa com base no BNA");
    expect(king.moedas.USD.venda).toBe(1205.16);
    expect(king.moedas.USD.compra).toBe(1002.474);
    expect(king.moedas.EUR.venda).toBe(1305.068);
    expect(king.moedas.EUR.compra).toBe(1085.579);
    expect(king.moedas.ZAR.venda).toBe(69.356);
    expect(king.moedas.ZAR.compra).toBe(57.692);
    expect(king.aviso).toMatch(/informal/);
    expect(king.notas.join(" ")).toMatch(/32%/);
    expect(snap.mercados[2].moedas.EUR.venda).toBe(1018.348);
    expect(snap.mercados[3].moedas.EUR.compra).toBe(1024.28);
    expect(snap.desactualizado).toBe(false);
    expect(snap.erros).toEqual([]);

    const digital = snap.mercados[4];
    expect(digital.nome).toBe("Digital");
    expect(digital.detalhe).toBe("Mercado digital");
    expect(digital.estimativa).toBe(true);
    expect(digital.fonte).toBe("Estimativa com base no BNA");
    expect(digital.moedas.USD.venda).toBe(1260);
    expect(digital.moedas.USD.compra).toBe(1048.091);
    expect(digital.moedas.EUR.venda).toBe(1364.454);
    expect(digital.moedas.EUR.compra).toBe(1134.978);
    expect(digital.moedas.ZAR.venda).toBe(72.513);
    expect(digital.moedas.ZAR.compra).toBe(60.317);
    expect(digital.notas[0]).toMatch(/2026-12-06/);
    expect(digital.notas[0]).toMatch(/126 000/);
    expect(digital.notas[0]).toMatch(/estimada/);
    expect(digital.aviso).toMatch(/estimada/);
    const kingRatio = king.moedas.USD.compra! / king.moedas.USD.venda!;
    expect(digital.moedas.USD.compra! / digital.moedas.USD.venda!).toBeCloseTo(kingRatio, 5);
  });

  it("usa a AngoCâmbio quando o REST oficial falha", () => {
    const snap = montarSnapshot({
      now: AGORA,
      anterior: null,
      bna: { ok: false, mensagem: "tempo esgotado" },
      ango: angoOk(),
      spreads,
    });
    const bna = snap.mercados[0];
    expect(bna.moedas.EUR.venda).toBeCloseTo(1018.889, 3);
    expect(bna.origem).toBe("angocambio");
    expect(bna.fonte).toBe("AngoCâmbio (taxa BNA)");
    expect(bna.dataFonte).toBe("2026-12-02T18:00:10+01:00");
    expect(bna.estimativa).toBe(false);
    expect(bna.moedas.EUR.anterior?.venda).toBeCloseTo(1025.713, 3);

    const king = snap.mercados[1];
    expect(king.origem).toBe("angocambio");
    expect(king.estimativa).toBe(false);
    expect(king.fonte).toBe("AngoCâmbio");
    expect(king.moedas.EUR.venda).toBeCloseTo(1344.933, 3);
    expect(king.moedas.USD.venda).toBeCloseTo(1205.16, 2);
    expect(snap.metodo).toBe("misto");
    const digital = snap.mercados.find((m) => m.id === "digital");
    expect(digital?.origem).toBe("estimativa");
    expect(digital?.moedas.USD.venda).toBe(1260);
    expect(snap.desactualizado).toBe(true);
    expect(snap.erros.map((e) => e.fonte)).toEqual(["bna"]);
  });

  it("estima o que o BNA deu e completa o resto com a AngoCâmbio", () => {
    const soUsd = quotesBna().filter((q) => q.moeda === "USD");
    const snap = montarSnapshot({
      now: AGORA,
      anterior: null,
      bna: bnaOk(soUsd, ["eur/b: tempo esgotado"]),
      ango: angoOk(),
      spreads,
    });
    const bna = snap.mercados[0];
    expect(bna.moedas.USD.venda).toBe(913);
    expect(bna.moedas.EUR.venda).toBeCloseTo(1018.889, 3);
    expect(bna.origem).toBe("misto");
    expect(bna.dataFonte).toBe("2026-12-03");
    const king = snap.mercados[1];
    expect(king.moedas.USD.venda).toBe(1205.16);
    expect(king.moedas.EUR.venda).toBeCloseTo(1344.933, 3);
    expect(king.origem).toBe("misto");
    expect(king.estimativa).toBe(false);
    expect(snap.metodo).toBe("misto");
  });

  it("guarda o valor anterior e marca desactualizado quando as duas fontes falham", () => {
    const anterior = snapshotCheio();
    const snap = montarSnapshot({
      now: new Date("2026-12-03T16:00:00.000Z"),
      anterior,
      bna: { ok: false, mensagem: "falha de rede" },
      ango: { ok: false, mensagem: "HTTP 503" },
      spreads,
    });
    expect(snap.metodo).toBe("cache");
    expect(snap.mercados[0].moedas.EUR.venda).toBeCloseTo(988.6877, 4);
    expect(snap.mercados[1].moedas.USD.venda).toBe(1205.16);
    expect(snap.mercados.every((m) => m.desactualizado)).toBe(true);
    expect(snap.mercados[1].notas[0]).toMatch(/último valor/);
    expect(snap.erros).toHaveLength(2);
  });

  it("não inventa taxas quando não há anterior", () => {
    const snap = montarSnapshot({
      now: AGORA,
      anterior: null,
      bna: { ok: false, mensagem: "falha de rede" },
      ango: { ok: false, mensagem: "HTTP 500" },
      spreads,
    });
    expect(snap.metodo).toBe("cache");
    expect(snap.mercados.every((m) => m.moedas.USD.venda == null && m.desactualizado)).toBe(true);
  });
});

describe("histórico", () => {
  it("usa o mês de Luanda, inclusive na viragem do dia", () => {
    expect(mesLuanda(new Date("2026-12-03T22:30:00.000Z"))).toBe("2026-12");
    expect(mesLuanda(new Date("2026-11-30T23:30:00.000Z"))).toBe("2026-12");
    expect(mesLuanda(new Date("2026-12-31T23:30:00.000Z"))).toBe("2027-01");
  });

  it("só acrescenta quando os valores mudam", () => {
    const primeiro = snapshotCheio();
    const inicial = acrescentarHistorico(null, entradaDe(primeiro), "2026-12");
    expect(inicial.acrescentado).toBe(true);
    expect(inicial.ficheiro.entradas).toHaveLength(1);

    const repetido = montarSnapshot({
      now: new Date("2026-12-03T15:40:00.000Z"),
      anterior: null,
      bna: bnaOk(),
      ango: null,
      spreads,
    });
    const igual = acrescentarHistorico(inicial.ficheiro, entradaDe(repetido), "2026-12");
    expect(igual.acrescentado).toBe(false);
    expect(igual.ficheiro.entradas).toHaveLength(1);

    const mudado = structuredClone(repetido);
    mudado.mercados[1].moedas.USD.venda = 1210;
    const novo = acrescentarHistorico(igual.ficheiro, entradaDe(mudado), "2026-12");
    expect(novo.acrescentado).toBe(true);
    expect(novo.ficheiro.entradas).toHaveLength(2);
    expect(novo.ficheiro.entradas[1].mercados.kinguila.moedas.USD.venda).toBe(1210);
  });

  it("recusa um ficheiro de outro mês", () => {
    expect(() => validarHistorico({ mes: "2026-11", entradas: [] }, "2026-12")).toThrow(/inválido/);
  });
});

describe("conversor", () => {
  it("compra moeda estrangeira pela venda e vende pela compra", () => {
    const king = snapshotCheio().mercados[1];
    const venda = taxaDaIntencao(king.moedas.USD, "comprar");
    const compra = taxaDaIntencao(king.moedas.USD, "vender");
    expect(venda).toBeCloseTo(1205.16, 2);
    expect(compra).toBeCloseTo(1002.474, 3);
    expect(converter(1_205_160, "AOA", "USD", venda!)).toBeCloseTo(1000, 4);
    expect(converter(1000, "USD", "AOA", compra!)).toBeCloseTo(1_002_474, 2);
    expect(converter(70, "ZAR", "AOA", 70)).toBeCloseTo(4900, 4);
    expect(converter(4900, "AOA", "ZAR", 70)).toBeCloseTo(70, 4);
    expect(converter(10, "USD", "EUR", venda!)).toBeNull();
    expect(converter(-1, "AOA", "USD", venda!)).toBeNull();
    expect(taxaDaIntencao({ compra: null, venda: null }, "comprar")).toBeNull();
  });

  it("aceita montantes com vírgula ou ponto de milhar", () => {
    expect(parseMontante("1.205,16")).toBeCloseTo(1205.16, 2);
    expect(parseMontante("1 000")).toBe(1000);
    expect(parseMontante("913")).toBe(913);
    expect(parseMontante("")).toBeNull();
    expect(parseMontante("abc")).toBeNull();
  });
});

describe("HTTP", () => {
  it("trata 201 como corpo válido e 404 como falha", () => {
    expect(httpComCorpo(201)).toBe(true);
    expect(httpComCorpo(200)).toBe(true);
    expect(httpComCorpo(404)).toBe(false);
    expect(httpComCorpo(199)).toBe(false);
  });
});
