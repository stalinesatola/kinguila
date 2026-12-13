import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { carregarTaxas } from "../src/carregar";
import { impressaoTaxas, montarSnapshot, parseAngoCambio, parseBnaResposta, type BnaQuote } from "../shared/normalizar";
import { validarSpreads } from "../shared/spreads";
import { garantirBoletim } from "../tgcloud/lib/boletim.js";
import { responder, interpretar } from "../tgcloud/lib/comandos.js";
import { MINI_APP_URL } from "../tgcloud/lib/publico.js";
import { IDADE_MAXIMA_MS, INTERVALO_FORCAR_MS, boletimFresco, pedidoDeRefresh } from "../tgcloud/lib/frescura.js";
import { recolher } from "../tgcloud/lib/obter.js";
import { impressaoTaxas as impressaoMotor, montarSnapshot as montarMotor } from "../tgcloud/lib/motor.js";

const spreads = validarSpreads(
  JSON.parse(readFileSync(new URL("../config/spreads.json", import.meta.url), "utf8")) as unknown,
);
const AGORA = new Date("2026-12-03T14:40:00.000Z");

function fixture(nome: string): unknown {
  return JSON.parse(readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), "utf8")) as unknown;
}

function quotesBna(): BnaQuote[] {
  return [
    "bna-usd-venda.json",
    "bna-usd-compra.json",
    "bna-eur-venda.json",
    "bna-eur-compra.json",
    "bna-zar-venda.json",
    "bna-zar-compra.json",
  ].map((nome) => parseBnaResposta(fixture(nome)));
}

function snapshotOficial() {
  return montarSnapshot({ now: AGORA, anterior: null, bna: { ok: true, quotes: quotesBna(), avisos: [] }, ango: null, spreads });
}

function fetchDasFontes(falharBna = false): { fetchImpl: typeof fetch; urls: string[] } {
  const urls: string[] = [];
  const fetchImpl: typeof fetch = async (url) => {
    const endereco = String(url);
    urls.push(endereco);
    if (endereco.includes("bna.ao")) {
      if (falharBna) return new Response("no", { status: 503 });
      const par = new URL(endereco).searchParams;
      const ficheiro = `bna-${par.get("moeda")}-${par.get("tipocambio") === "b" ? "venda" : "compra"}.json`;
      return new Response(JSON.stringify(fixture(ficheiro)), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (endereco.includes("unitransfer")) {
      const html = readFileSync(new URL("./fixtures/unitransfer.html", import.meta.url), "utf8");
      return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
    }
    return new Response(JSON.stringify(fixture("angocambio.json")), { status: 201, headers: { "content-type": "application/json" } });
  };
  return { fetchImpl, urls };
}

describe("motor publicado", () => {
  it("coincide com a normalização TypeScript", () => {
    const oficial = snapshotOficial();
    const peloMotor = montarMotor({
      now: AGORA,
      anterior: null,
      bna: { ok: true, quotes: quotesBna(), avisos: [] },
      ango: null,
      spreads,
    });
    expect(impressaoMotor(peloMotor)).toBe(impressaoTaxas(oficial));
  });
});

describe("recolha", () => {
  it("não chama a AngoCâmbio quando o BNA vem completo", async () => {
    const { fetchImpl, urls } = fetchDasFontes(false);
    const snapshot = await recolher(fetchImpl, null, AGORA, { pausaMs: 0 });
    expect(urls.some((url) => url.includes("rokesanteiro"))).toBe(false);
    expect(snapshot.metodo).toBe("bna");
    expect(snapshot.mercados[1].moedas.EUR.venda).toBe(1305.068);
    const casa = snapshot.mercados.find((m: { id: string }) => m.id === "casas");
    expect(casa?.origem).toBe("unitransfer");
    expect(casa?.moedas.USD.compra).toBe(1000);
    expect(casa?.moedas.USD.venda).toBe(1160);
  });

  it("usa a AngoCâmbio se o BNA falhar", async () => {
    const { fetchImpl, urls } = fetchDasFontes(true);
    const snapshot = await recolher(fetchImpl, null, AGORA, { pausaMs: 0 });
    expect(urls.some((url) => url.includes("rokesanteiro"))).toBe(true);
    expect(snapshot.metodo).toBe("misto");
    expect(snapshot.mercados.find((m: { id: string }) => m.id === "digital")?.moedas.USD.venda).toBe(1260);
    expect(snapshot.mercados[0].fonte).toBe("AngoCâmbio (taxa BNA)");
    expect(snapshot.mercados[1].moedas.EUR.venda).toBeCloseTo(1344.933, 3);
    expect(parseAngoCambio(fixture("angocambio.json")).cartas.kinguila?.moedas.EUR?.venda).toBeCloseTo(1344.933, 3);
  });
});

describe("cache", () => {
  it("renova ao fim de uma hora e arquiva só quando os valores mudam", async () => {
    const base = snapshotOficial();
    const gravados: unknown[] = [];
    const arquivo: string[] = [];
    const impressao = impressaoTaxas(base);
    const primeira = await garantirBoletim({
      agora: 1_000,
      ler: async () => null,
      gravar: async (_snapshot: unknown, verificadoEm: number, marca: string) => {
        gravados.push({ verificadoEm, marca });
      },
      arquivar: async (_snapshot: unknown, marca: string) => {
        arquivo.push(marca);
      },
      recolher: async () => base,
      impressao: impressaoTaxas,
    });
    expect(primeira.origem).toBe("rede");
    expect(arquivo).toHaveLength(1);

    const segunda = await garantirBoletim({
      agora: 1_000 + IDADE_MAXIMA_MS - 1,
      ler: async () => ({ snapshot: base, verificadoEm: 1_000, impressao }),
      gravar: async () => {
        throw new Error("não devia gravar");
      },
      arquivar: async () => {
        throw new Error("não devia arquivar");
      },
      recolher: async () => {
        throw new Error("não devia recolher");
      },
      impressao: impressaoTaxas,
    });
    expect(segunda.origem).toBe("cache");
    expect(boletimFresco(1_000, 1_000 + IDADE_MAXIMA_MS)).toBe(false);

    const terceira = await garantirBoletim({
      agora: 1_000 + IDADE_MAXIMA_MS,
      ler: async () => ({ snapshot: base, verificadoEm: 1_000, impressao }),
      gravar: async () => {
        gravados.push("segunda-gravacao");
      },
      arquivar: async () => {
        arquivo.push("outra");
      },
      recolher: async () => base,
      impressao: impressaoTaxas,
    });
    expect(terceira.origem).toBe("rede");
    expect(arquivo).toEqual([impressao]);
  });

  it("devolve a cache quando a rede falha", async () => {
    const base = snapshotOficial();
    const resultado = await garantirBoletim({
      agora: 5_000,
      ler: async () => ({ snapshot: base, verificadoEm: 0, impressao: "antiga" }),
      gravar: async () => {
        throw new Error("não devia gravar");
      },
      arquivar: async () => {
        throw new Error("não devia arquivar");
      },
      recolher: async () => {
        throw new Error("rede");
      },
      impressao: impressaoTaxas,
    });
    expect(resultado.origem).toBe("cache");
    expect(resultado.snapshot).toBe(base);
  });

  it("o refresh ignora a hora mas não pede de novo dentro de um minuto", async () => {
    const base = snapshotOficial();
    let recolhas = 0;
    const boletim = (agora: number, verificadoEm: number) =>
      garantirBoletim({
        agora,
        forcar: true,
        ler: async () => ({ snapshot: base, verificadoEm, impressao: impressaoTaxas(base) }),
        gravar: async () => undefined,
        arquivar: async () => undefined,
        recolher: async () => {
          recolhas += 1;
          return base;
        },
        impressao: impressaoTaxas,
      });

    const limitado = await boletim(60_000, 60_000 - INTERVALO_FORCAR_MS + 1);
    expect(limitado.origem).toBe("cache");
    expect(recolhas).toBe(0);

    const renovado = await boletim(60_000 + INTERVALO_FORCAR_MS, 60_000);
    expect(renovado.origem).toBe("rede");
    expect(recolhas).toBe(1);
    expect(pedidoDeRefresh({ refresh: 1 })).toBe(true);
    expect(pedidoDeRefresh({ refresh: "1" })).toBe(true);
    expect(pedidoDeRefresh({})).toBe(false);
    expect(pedidoDeRefresh(null)).toBe(false);
  });
});

describe("comandos", () => {
  it("reconhece /start, /taxas e /ajuda, com ou sem @bot", () => {
    expect(interpretar("/start@kinguilabot")).toBe("start");
    expect(interpretar("/taxas")).toBe("taxas");
    expect(interpretar("/ajuda agora")).toBe("ajuda");
    expect(interpretar("olá")).toBeNull();
  });

  it("o /start só leva botão quando há URL https", () => {
    expect(responder("start", { miniAppUrl: "" }).reply_markup).toBeUndefined();
    const comUrl = responder("start", { miniAppUrl: "https://app1.tgcloud.ai/" });
    const teclado = comUrl.reply_markup;
    if (!teclado) throw new Error("botão em falta");
    expect(teclado.inline_keyboard[0][0].web_app.url).toBe("https://app1.tgcloud.ai/");
    const oficial = responder("start", { miniAppUrl: MINI_APP_URL });
    expect(oficial.reply_markup?.inline_keyboard[0][0].web_app.url).toBe("https://app9273090491.tgcloud.ai/");
  });

  it("o /taxas resume os quatro cartões", () => {
    const texto = responder("taxas", { snapshot: snapshotOficial() }).text;
    expect(texto).toMatch(/BNA/);
    expect(texto).toMatch(/Kinguila/);
    expect(texto).toMatch(/Bancos comerciais/);
    expect(texto).toMatch(/Casa de câmbio/);
    expect(texto).toMatch(/1305,07 Kz/);
    expect(texto).toMatch(/ZAR/);
    expect(texto).toMatch(/69,36 Kz/);
  });
});

describe("carregamento no Mini App", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("prefere o endpoint e cai no JSON se ele falhar", async () => {
    const oficial = snapshotOficial();
    const peloEndpoint = await carregarTaxas({
      baseUrl: "/",
      chamar: async () => oficial,
    });
    expect(peloEndpoint.via).toBe("telegram");

    const fetchMock = vi.fn(async () => new Response(JSON.stringify(oficial), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const peloFicheiro = await carregarTaxas({
      baseUrl: "/",
      chamar: async () => {
        throw new Error("UNAUTHORIZED");
      },
    });
    expect(peloFicheiro.via).toBe("ficheiro");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("um refresh falhado não substitui os dados pelo JSON", async () => {
    const fetchMock = vi.fn(async () => new Response("no", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      carregarTaxas({
        baseUrl: "/",
        refresh: true,
        chamar: async () => {
          throw new Error("falha");
        },
      }),
    ).rejects.toThrow(/falha/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fora do Telegram o refresh lê o ficheiro quando não há initData", async () => {
    const oficial = snapshotOficial();
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(oficial), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const resultado = await carregarTaxas({
      baseUrl: "/",
      refresh: true,
      chamar: async () => {
        throw new Error("WebAppServerlessInitDataUnavailable");
      },
    });
    expect(resultado.via).toBe("ficheiro");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fora do Telegram o refresh pede o ficheiro com refresh=1", async () => {
    const oficial = snapshotOficial();
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(oficial), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const resultado = await carregarTaxas({ baseUrl: "/kinguila/", refresh: true });
    expect(resultado.via).toBe("ficheiro");
    expect(fetchMock).toHaveBeenCalledWith("/kinguila/data/taxas.json?refresh=1", expect.anything());
  });
});
