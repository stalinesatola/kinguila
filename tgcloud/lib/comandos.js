const kz = new Intl.NumberFormat("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function dinheiro(valor) {
  if (valor == null || !Number.isFinite(valor)) return "—";
  return `${kz.format(valor)} Kz`;
}

export function interpretar(texto) {
  const primeira = String(texto ?? "").trim().split(/\s+/)[0] ?? "";
  const comando = primeira.split("@")[0].toLowerCase();
  if (comando === "/start" || comando === "/taxas" || comando === "/ajuda") return comando.slice(1);
  return null;
}

export function responder(comando, { snapshot, miniAppUrl } = {}) {
  if (comando === "start") return textoStart(miniAppUrl);
  if (comando === "ajuda") return { text: textoAjuda() };
  if (comando === "taxas") return { text: textoTaxas(snapshot) };
  return { text: "Não reconheço esse comando. Use /start, /taxas ou /ajuda." };
}

function textoStart(miniAppUrl) {
  const text = [
    "Olá. Eu sou o Kinguila, o boletim do câmbio em Angola.",
    "",
    "Abra o Mini App para ver o BNA, o kinguila, os bancos, a casa de câmbio, o mercado digital e o conversor. Os valores são indicativos.",
  ].join("\n");
  if (!miniAppUrl || !miniAppUrl.startsWith("https://")) return { text };
  return {
    text,
    reply_markup: {
      inline_keyboard: [[{ text: "Abrir Kinguila", web_app: { url: miniAppUrl } }]],
    },
  };
}

function textoAjuda() {
  return [
    "O cartão do BNA é a taxa oficial. Bancos comerciais, casa de câmbio e kinguila são estimativas calibradas em 2 de Dezembro de 2026. O Digital calibra a venda em 6 de Dezembro de 2026 (100 USD a 126 000 Kz); a compra desse cartão é estimada.",
    "",
    "Se o BNA não responder, o boletim usa os valores publicados pela AngoCâmbio e indica a fonte.",
    "",
    "O câmbio faz-se só em instituições autorizadas pelo BNA. A taxa do kinguila é informação, não uma oferta.",
    "",
    "Comandos: /start, /taxas, /ajuda.",
  ].join("\n");
}

function textoTaxas(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.mercados)) {
    return "Ainda não há taxas. Abra o Mini App ou tente de novo dentro de momentos.";
  }
  const linhas = snapshot.mercados.map((mercado) => {
    const origem = mercado.estimativa ? "estimativa" : mercado.fonte;
    const linhasMoeda = ["USD", "EUR", "ZAR"].map((codigo) => {
      const lado = mercado.moedas?.[codigo] ?? {};
      return `${codigo} compra ${dinheiro(lado.compra)} · venda ${dinheiro(lado.venda)}`;
    });
    return [`${mercado.nome} (${origem})`, ...linhasMoeda].join("\n");
  });
  const aviso = snapshot.desactualizado ? "\n\nAtenção: uma ou mais fontes não actualizaram." : "";
  return `${linhas.join("\n\n")}${aviso}\n\nValores indicativos.`;
}
