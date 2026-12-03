import { integer, table, text } from "sdk/db";

/** Último boletim. A linha id=1 é a cache; verificadoEm é unix ms. */
export const boletim = table("boletim", {
  id: integer("id").primaryKey(),
  payload: text("payload").notNull(),
  impressao: text("impressao").notNull(),
  verificadoEm: integer("verificado_em").notNull(),
});

/** Histórico só quando compra, venda ou a data da fonte mudam. */
export const historico = table("historico", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  em: text("em").notNull(),
  impressao: text("impressao").notNull(),
  payload: text("payload").notNull(),
});
