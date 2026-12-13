import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

import { carregarTaxas, TAXAS_PUBLICADAS } from "../src/carregar";

const base = JSON.parse(readFileSync(new URL("../data/taxas.json", import.meta.url), "utf8"));

function comData(iso: string) {
  return { ...base, actualizadoEm: iso };
}

function resposta(corpo: unknown, ok = true) {
  return { ok, json: async () => corpo } as unknown as Response;
}

afterEach(() => vi.unstubAllGlobals());

describe("carregarTaxas sem endpoint do Telegram", () => {
  it("usa o JSON publicado no Pages quando é mais recente que a cópia local", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.startsWith(TAXAS_PUBLICADAS) ? resposta(comData("2026-12-13T17:00:00.000Z")) : resposta(comData("2026-12-06T22:07:22.816Z")),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { snapshot } = await carregarTaxas({ baseUrl: "/" });
    expect(snapshot.actualizadoEm).toBe("2026-12-13T17:00:00.000Z");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("mantém a cópia local quando o publicado falha", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => (url.startsWith(TAXAS_PUBLICADAS) ? resposta(null, false) : resposta(comData("2026-12-06T22:07:22.816Z")))),
    );
    const { snapshot } = await carregarTaxas({ baseUrl: "/" });
    expect(snapshot.actualizadoEm).toBe("2026-12-06T22:07:22.816Z");
  });

  it("prefere a resposta do endpoint do Telegram", async () => {
    const fetchMock = vi.fn(async () => resposta(comData("2026-12-13T17:00:00.000Z")));
    vi.stubGlobal("fetch", fetchMock);
    const { snapshot, via } = await carregarTaxas({ baseUrl: "/", chamar: async () => comData("2026-12-13T18:00:00.000Z") });
    expect(via).toBe("telegram");
    expect(snapshot.actualizadoEm).toBe("2026-12-13T18:00:00.000Z");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
