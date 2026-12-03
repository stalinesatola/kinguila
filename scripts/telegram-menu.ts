import { existsSync, readFileSync } from "node:fs";

/**
 * Define o botão de menu e os comandos de @kinguilabot.
 * Não há webhook: os comandos não respondem sozinhos; o Mini App abre pelo botão.
 * O token vem de TELEGRAM_BOT_TOKEN e nunca é escrito nem impresso.
 */

function carregarEnv(): void {
  if (!existsSync(".env")) return;
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Z0-9_]+$/.test(key) || process.env[key]) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function urlDoMiniApp(): string {
  const bruto = process.env.MINI_APP_URL?.trim() || "https://stalinesatola.github.io/kinguila/";
  if (!bruto.startsWith("https://")) {
    console.error("MINI_APP_URL tem de começar por https://");
    process.exit(1);
  }
  return bruto.endsWith("/") ? bruto : `${bruto}/`;
}

async function telegram(token: string, method: string, payload: unknown): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    console.error(`${method} falhou: tempo esgotado ou rede`);
    process.exit(1);
  }

  let data: { ok?: boolean; description?: string } = {};
  try {
    data = (await response.json()) as { ok?: boolean; description?: string };
  } catch {
    /* a API devolveu um corpo que não é JSON */
  }
  if (!response.ok || data.ok === false) {
    console.error(`${method} falhou: ${data.description || `HTTP ${response.status}`}`);
    process.exit(1);
  }
  console.log(`${method}: ok`);
}

async function main(): Promise<void> {
  carregarEnv();
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    console.error("Falta TELEGRAM_BOT_TOKEN. Crie o segredo no repositório. O token não fica no git.");
    process.exit(1);
  }
  const url = urlDoMiniApp();
  console.log(`Mini App: ${url}`);
  console.log("Bot: https://t.me/kinguilabot");

  await telegram(token, "setChatMenuButton", {
    menu_button: {
      type: "web_app",
      text: "Taxas",
      web_app: { url },
    },
  });

  await telegram(token, "setMyCommands", {
    commands: [
      { command: "start", description: "Abrir o Kinguila pelo botão Taxas" },
      { command: "taxas", description: "Ver o câmbio no Mini App" },
      { command: "ajuda", description: "Fontes e aviso legal no Mini App" },
    ],
  });
}

main().catch(() => {
  console.error("Falha ao configurar o bot. O token não foi impresso.");
  process.exitCode = 1;
});
