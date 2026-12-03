import { api } from "sdk";
import { interpretar, responder } from "../lib/comandos.js";
import { MINI_APP_URL } from "../lib/publico.js";
import { taxasActuais } from "../lib/servico.js";

export default async function (message) {
  const comando = interpretar(message.text);
  if (!comando) return;

  let snapshot = null;
  if (comando === "taxas") {
    try {
      snapshot = (await taxasActuais()).snapshot;
    } catch (error) {
      console.error(error instanceof Error ? error.message : "falha nas taxas");
      await api.sendMessage({
        chat_id: message.chat.id,
        text: "Não consegui ler as taxas agora. Tente de novo dentro de momentos.",
      });
      return;
    }
  }

  const resposta = responder(comando, { snapshot, miniAppUrl: MINI_APP_URL });
  await api.sendMessage({
    chat_id: message.chat.id,
    text: resposta.text,
    reply_markup: resposta.reply_markup,
  });
}
