import { db, fetch } from "sdk";
import { eq } from "sdk/db";
import { boletim, historico } from "../schema.js";
import { garantirBoletim } from "./boletim.js";
import { impressaoTaxas } from "./motor.js";
import { recolher } from "./obter.js";

export function taxasActuais(opcoes = {}) {
  return garantirBoletim({
    forcar: opcoes.refrescar === true,
    async ler() {
      const row = await db.select().from(boletim).where(eq(boletim.id, 1)).get();
      if (!row) return null;
      return {
        snapshot: JSON.parse(row.payload),
        verificadoEm: row.verificadoEm,
        impressao: row.impressao,
      };
    },
    async gravar(snapshot, verificadoEm, impressao) {
      const payload = JSON.stringify(snapshot);
      await db
        .insert(boletim)
        .values({ id: 1, payload, verificadoEm, impressao })
        .onConflictDoUpdate({
          target: boletim.id,
          set: { payload, verificadoEm, impressao },
        })
        .run();
    },
    async arquivar(snapshot, impressao) {
      await db
        .insert(historico)
        .values({ em: snapshot.actualizadoEm, impressao, payload: JSON.stringify(snapshot) })
        .run();
    },
    recolher: (anterior, agora) => recolher(fetch, anterior, agora),
    impressao: impressaoTaxas,
  });
}
