import { describe, expect, it } from "vitest";

import { diaLuanda, estadoBna } from "../src/bnaEstado";

describe("estado do BNA", () => {
  it("trata a meia-noite de Luanda, não a de UTC", () => {
    expect(diaLuanda(new Date("2026-12-06T23:30:00.000Z"))).toBe("2026-12-07");
    expect(diaLuanda(new Date("2026-12-07T22:30:00.000Z"))).toBe("2026-12-07");
    expect(diaLuanda(new Date("2026-12-07T23:30:00.000Z"))).toBe("2026-12-08");
  });

  it("diz quando a taxa publicada é a de hoje", () => {
    const hoje = new Date("2026-12-07T10:00:00.000Z");
    expect(estadoBna("2026-12-07", hoje)).toEqual({
      tipo: "actual",
      texto: "BNA actualizado (7 dez 2026)",
    });
  });

  it("avisa quando a última taxa ainda é de outro dia", () => {
    const hoje = new Date("2026-12-07T08:00:00.000Z");
    expect(estadoBna("2026-12-04", hoje)).toEqual({
      tipo: "atrasado",
      texto: "BNA ainda sem taxa de hoje — última de 4 dez",
    });
    expect(estadoBna(null, hoje).texto).toBe("BNA ainda sem taxa de hoje");
  });
});
