// config/spreads.json
var spreads_default = {
  calibradoEm: "2026-12-02",
  fonteCalibracao: "Boletim p\xFAblico da AngoC\xE2mbio de 2026-12-02 18:00:10 (Africa/Luanda). As margens s\xE3o iguais em USD e EUR e repetem-se na taxa anterior. O ZAR usa as mesmas margens: o BNA publica a taxa oficial e a AngoC\xE2mbio n\xE3o traz rand nesse boletim.",
  casasDecimais: 3,
  mercados: {
    bancos: { compra: 3e-3, venda: 0.03 },
    casas: { compra: 0.036, venda: 0.22 },
    kinguila: { compra: 0.098, venda: 0.32 },
    digital: {
      venda: 0.380065717415115,
      compra: 0.147963755849846,
      calibradoEm: "2026-12-06",
      ancoraVendaKz: 1260,
      compraEstimada: true,
      nota: "Venda +38,01% sobre o BNA, calibrada em 2026-12-06 com uma compra real de 100 USD a 126 000 Kz (1 260 Kz por USD; o BNA vendia a 913,00). A compra \xE9 estimada: usa a mesma raz\xE3o compra/venda do Kinguila (1,098/1,32), n\xE3o uma compra real."
    }
  }
};

// shared/http.ts
function httpComCorpo(status) {
  return status >= 200 && status < 300;
}
function mensagemErro(error) {
  const texto = error instanceof Error && error.message ? error.message : "erro desconhecido";
  return texto.replace(/\s+/g, " ").slice(0, 180);
}

// shared/spreads.ts
var MERCADOS = ["kinguila", "bancos", "casas", "digital"];
function validarSpreads(v) {
  if (!v || typeof v !== "object") throw new Error("configura\xE7\xE3o de margens inv\xE1lida");
  const bruto = v;
  if (typeof bruto.calibradoEm !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(bruto.calibradoEm)) {
    throw new Error("data de calibra\xE7\xE3o inv\xE1lida");
  }
  if (typeof bruto.fonteCalibracao !== "string" || bruto.fonteCalibracao.trim() === "") {
    throw new Error("fonte de calibra\xE7\xE3o em falta");
  }
  if (typeof bruto.casasDecimais !== "number" || !Number.isInteger(bruto.casasDecimais) || bruto.casasDecimais < 0 || bruto.casasDecimais > 6) {
    throw new Error("casas decimais inv\xE1lidas");
  }
  if (!bruto.mercados || typeof bruto.mercados !== "object") throw new Error("margens em falta");
  const mercados = {};
  for (const id of MERCADOS) {
    const margem = bruto.mercados[id];
    if (!margem || !numeroMargem(margem.compra) || !numeroMargem(margem.venda)) {
      throw new Error(`margem inv\xE1lida em ${id}`);
    }
    mercados[id] = {
      compra: margem.compra,
      venda: margem.venda,
      ...typeof margem.calibradoEm === "string" ? { calibradoEm: margem.calibradoEm } : {},
      ...typeof margem.ancoraVendaKz === "number" ? { ancoraVendaKz: margem.ancoraVendaKz } : {},
      ...margem.compraEstimada === true ? { compraEstimada: true } : {},
      ...typeof margem.nota === "string" && margem.nota.trim() !== "" ? { nota: margem.nota.trim() } : {}
    };
  }
  return {
    calibradoEm: bruto.calibradoEm,
    fonteCalibracao: bruto.fonteCalibracao.trim(),
    casasDecimais: bruto.casasDecimais,
    mercados
  };
}
function numeroMargem(v) {
  return typeof v === "number" && Number.isFinite(v) && v > -0.5 && v < 5;
}
function estimarTaxa(base, margem, casas) {
  const factor = 10 ** casas;
  return Math.round(base * (1 + margem) * factor) / factor;
}
function textoMargem(margem) {
  const pct = Math.round(margem * 1e4) / 100;
  const texto = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 2 }).format(pct);
  return `${texto}%`;
}

// shared/tipos.ts
var MOEDAS = ["USD", "EUR", "ZAR"];
var ORDEM_MERCADOS = ["bna", "kinguila", "bancos", "casas", "digital"];
var MERCADO_META = {
  bna: {
    nome: "BNA",
    detalhe: "Taxa de refer\xEAncia",
    aviso: null
  },
  kinguila: {
    nome: "Kinguila",
    detalhe: "Mercado paralelo",
    aviso: "Taxa do mercado informal, apenas para informa\xE7\xE3o. N\xE3o \xE9 uma oferta de c\xE2mbio."
  },
  bancos: {
    nome: "Bancos comerciais",
    detalhe: "Taxas anunciadas",
    aviso: null
  },
  casas: {
    nome: "Casa de c\xE2mbio",
    detalhe: "Casas de c\xE2mbio",
    aviso: null
  },
  digital: {
    nome: "Digital",
    detalhe: "Mercado digital",
    aviso: "A compra n\xE3o foi observada: \xE9 estimada pela raz\xE3o compra/venda do Kinguila. N\xE3o \xE9 uma oferta."
  }
};
var FONTE_BNA = {
  nome: "Banco Nacional de Angola",
  url: "https://www.bna.ao"
};
var FONTE_ANGO = {
  nome: "AngoC\xE2mbio",
  url: "https://angocambio.ao"
};
var IDS = new Set(ORDEM_MERCADOS);

// shared/numeros.ts
function arredondarTaxa(n) {
  return Math.round(n * 1e6) / 1e6;
}
function parseNumeroObrigatorio(v, mensagem) {
  const n = parseNumero(v);
  if (n == null) throw new Error(mensagem);
  return arredondarTaxa(n);
}
function parseNumeroOpcional(v) {
  if (v == null || v === "") return null;
  const n = parseNumero(v);
  if (n == null) return null;
  return arredondarTaxa(n);
}
function parseNumero(v) {
  if (typeof v === "number") {
    return Number.isFinite(v) ? v : null;
  }
  if (typeof v !== "string") return null;
  let s = v.trim().replace(/\s+/g, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function normalizarDataAngo(raw) {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/);
  if (!m) return null;
  return `${m[1]}T${m[2]}+01:00`;
}

// shared/normalizar.ts
var CARTAS_ANGO = [
  { id: "bna", bloco: "taxaBNA", prefixo: "taxaBNA", nome: "taxa BNA" },
  { id: "bancos", bloco: "taxaBancoComercial", prefixo: "taxaBancoComercial", nome: "bancos comerciais" },
  { id: "casas", bloco: "taxaCasaCambio", prefixo: "taxaCasaCambio", nome: "casa de c\xE2mbio" },
  { id: "kinguila", bloco: "taxaParalelo", prefixo: "taxaParalelo", nome: "kinguila" }
];
function parseBnaResposta(body) {
  if (!body || typeof body !== "object") throw new Error("resposta BNA inv\xE1lida");
  const rec = body;
  if (rec.success !== true) throw new Error("BNA indicou insucesso");
  if (!Array.isArray(rec.genericResponse) || rec.genericResponse.length === 0) {
    throw new Error("BNA sem taxa na resposta");
  }
  const row = rec.genericResponse[0];
  if (!row || typeof row !== "object") throw new Error("BNA sem taxa na resposta");
  const item = row;
  const taxa = parseNumeroObrigatorio(item.taxa, "taxa inv\xE1lida");
  if (taxa <= 0) throw new Error("taxa BNA inv\xE1lida");
  const codigo = String(item.codigoMoeda ?? "").trim().toUpperCase();
  if (!MOEDAS.includes(codigo)) {
    throw new Error(`moeda BNA n\xE3o suportada: ${codigo || "vazia"}`);
  }
  const dataRaw = typeof item.data === "string" ? item.data.trim() : "";
  return {
    moeda: codigo,
    tipo: ladoBna(item),
    taxa,
    data: /^\d{4}-\d{2}-\d{2}$/.test(dataRaw) ? dataRaw : null
  };
}
function ladoBna(item) {
  const tipo = String(item.tipoCambio ?? "").trim().toUpperCase();
  if (tipo === "B" || tipo === "G") return tipo;
  const desc = String(item.descricaoTipoCambio ?? "").toUpperCase();
  if (desc.includes("VENDA")) return "B";
  if (desc.includes("COMPRA")) return "G";
  throw new Error("tipo de c\xE2mbio BNA desconhecido");
}
function parseAngoCambio(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("resposta AngoC\xE2mbio inv\xE1lida");
  }
  const root = body;
  const cartas = {};
  const avisos = [];
  for (const spec of CARTAS_ANGO) {
    try {
      cartas[spec.id] = parseCartaAngo(root[spec.bloco], spec);
    } catch (error) {
      const texto = error instanceof Error ? error.message : "bloco inv\xE1lido";
      avisos.push(`${spec.nome}: ${texto}`);
    }
  }
  if (Object.keys(cartas).length === 0) {
    throw new Error(avisos.join("; ") || "AngoC\xE2mbio sem cart\xF5es");
  }
  return { cartas, avisos };
}
function parseCartaAngo(bloco, spec) {
  if (!bloco || typeof bloco !== "object") throw new Error("bloco em falta");
  const rec = bloco;
  const usdVenda = cotacao(rec[`${spec.prefixo}USDHomeVenda`]);
  const usdCompra = cotacao(rec[`${spec.prefixo}USDHomeCompra`]);
  const eurVenda = cotacao(rec[`${spec.prefixo}EURHomeVenda`]);
  const eurCompra = cotacao(rec[`${spec.prefixo}EURHomeCompra`]);
  return {
    id: spec.id,
    dataFonte: normalizarDataAngo(rec[`${spec.prefixo}UltimaData`]),
    moedas: {
      USD: ladoAngo(usdVenda, usdCompra),
      EUR: ladoAngo(eurVenda, eurCompra),
      ZAR: ladoAngoOpcional(rec[`${spec.prefixo}ZARHomeVenda`], rec[`${spec.prefixo}ZARHomeCompra`])
    }
  };
}
function ladoAngo(venda, compra) {
  return {
    venda: venda.preco,
    compra: compra.preco,
    anteriorVenda: venda.anterior,
    anteriorCompra: compra.anterior
  };
}
function ladoAngoOpcional(vendaRaw, compraRaw) {
  if (vendaRaw == null && compraRaw == null) return null;
  const venda = vendaRaw == null ? null : cotacao(vendaRaw);
  const compra = compraRaw == null ? null : cotacao(compraRaw);
  return {
    venda: venda?.preco ?? null,
    compra: compra?.preco ?? null,
    anteriorVenda: venda?.anterior ?? null,
    anteriorCompra: compra?.anterior ?? null
  };
}
function cotacao(v) {
  if (!v || typeof v !== "object") throw new Error("cota\xE7\xE3o em falta");
  const rec = v;
  const preco = parseNumeroObrigatorio(rec.preco, "pre\xE7o inv\xE1lido");
  if (preco <= 0) throw new Error("pre\xE7o inv\xE1lido");
  return { preco, anterior: parseNumeroOpcional(rec.taxaAnterior) };
}
function montarSnapshot(input) {
  const erros = [];
  if (!input.bna.ok) erros.push({ fonte: "bna", mensagem: input.bna.mensagem });
  else if (input.bna.quotes.length === 0) erros.push({ fonte: "bna", mensagem: "sem taxas na resposta" });
  else if (input.bna.avisos.length > 0) {
    erros.push({ fonte: "bna", mensagem: input.bna.avisos.join("; ") });
  }
  if (input.ango && !input.ango.ok) erros.push({ fonte: "angocambio", mensagem: input.ango.mensagem });
  else if (input.ango?.ok && input.ango.avisos.length > 0) {
    erros.push({ fonte: "angocambio", mensagem: input.ango.avisos.join("; ") });
  }
  const quotes = input.bna.ok ? input.bna.quotes : [];
  const cartas = input.ango?.ok ? input.ango.cartas : {};
  const dataOficial = dataMaisRecente(quotes);
  const mercados = ORDEM_MERCADOS.map((id) => {
    if (id === "bna") {
      return montarBna(quotes, cartas.bna, dataOficial, mercadoAnterior(input.anterior, id));
    }
    return montarEstimado(
      id,
      quotes,
      id === "digital" ? void 0 : cartas[id],
      dataOficial,
      input.spreads,
      mercadoAnterior(input.anterior, id),
      id === "digital" ? cartas.bna : void 0
    );
  });
  return {
    versao: 1,
    actualizadoEm: input.now.toISOString(),
    fuso: "Africa/Luanda",
    metodo: metodoDe(mercados),
    desactualizado: erros.length > 0 || mercados.some((m) => m.desactualizado),
    erros,
    mercados
  };
}
function mercadoAnterior(anterior, id) {
  return anterior?.mercados.find((m) => m.id === id);
}
function montarBna(quotes, fallback, dataOficial, anterior) {
  const lados = {
    USD: ladoOficial("USD", quotes, fallback, anterior),
    EUR: ladoOficial("EUR", quotes, fallback, anterior),
    ZAR: ladoOficial("ZAR", quotes, fallback, anterior)
  };
  if (!temValor(lados)) {
    if (anterior) {
      return copiaDesactualizada(anterior, "A mostrar o \xFAltimo valor do BNA; as fontes falharam nesta actualiza\xE7\xE3o.");
    }
    return vazio("bna", ["Sem leitura do BNA nem da taxa BNA da AngoC\xE2mbio."]);
  }
  const origem = origemDosLados(lados);
  const soAngo = origem === "angocambio";
  const notas = [];
  if (soAngo) {
    notas.push("REST oficial do BNA indispon\xEDvel nesta actualiza\xE7\xE3o. A mostrar a taxa BNA publicada pela AngoC\xE2mbio.");
  } else if (origem === "misto") {
    notas.push("Parte dos valores \xE9 a taxa BNA publicada pela AngoC\xE2mbio, porque o REST oficial n\xE3o devolveu todos os pares.");
  }
  return {
    ...baseMercado("bna", soAngo ? "AngoC\xE2mbio (taxa BNA)" : FONTE_BNA.nome, soAngo ? FONTE_ANGO.url : FONTE_BNA.url),
    origem,
    estimativa: false,
    dataFonte: soAngo ? fallback?.dataFonte ?? null : dataOficial,
    moedas: { USD: publicar(lados.USD), EUR: publicar(lados.EUR), ZAR: publicar(lados.ZAR) },
    desactualizado: false,
    notas
  };
}
function montarEstimado(id, quotes, carta, dataOficial, spreads, anterior, baseFallback) {
  const margem = spreads.mercados[id];
  const lados = {
    USD: ladoEstimado("USD", quotes, carta, margem, spreads.casasDecimais, anterior, baseFallback?.moedas.USD),
    EUR: ladoEstimado("EUR", quotes, carta, margem, spreads.casasDecimais, anterior, baseFallback?.moedas.EUR),
    ZAR: ladoEstimado("ZAR", quotes, carta, margem, spreads.casasDecimais, anterior, baseFallback?.moedas.ZAR)
  };
  if (!temValor(lados)) {
    if (anterior) {
      return copiaDesactualizada(anterior, "A mostrar o \xFAltimo valor; o BNA e a AngoC\xE2mbio falharam nesta actualiza\xE7\xE3o.");
    }
    return vazio(id, ["Sem taxa oficial do BNA nem valor da AngoC\xE2mbio."]);
  }
  const origem = origemDosLados(lados);
  const venda = textoMargem(margem.venda);
  const compra = textoMargem(margem.compra);
  const quando = margem.calibradoEm ?? spreads.calibradoEm;
  const notas = [];
  if (origem === "estimativa" && margem.nota) {
    notas.push(margem.nota);
  } else if (origem === "estimativa") {
    notas.push(
      `Estimativa com base no BNA: venda +${venda} e compra +${compra}. Calibrada em ${quando}.`
    );
  } else if (origem === "angocambio") {
    notas.push("REST oficial do BNA indispon\xEDvel. A mostrar o valor publicado pela AngoC\xE2mbio, n\xE3o a estimativa.");
  } else {
    notas.push(
      `Onde h\xE1 taxa oficial, a estimativa usa venda +${venda} e compra +${compra} (calibrada em ${spreads.calibradoEm}). Onde faltou, usa-se a AngoC\xE2mbio.`
    );
  }
  const soAngo = origem === "angocambio";
  return {
    ...baseMercado(id, soAngo ? FONTE_ANGO.nome : "Estimativa com base no BNA", soAngo ? FONTE_ANGO.url : FONTE_BNA.url),
    origem,
    estimativa: origem === "estimativa",
    dataFonte: dataOficial ?? baseFallback?.dataFonte ?? (soAngo ? carta?.dataFonte ?? null : null),
    moedas: { USD: publicar(lados.USD), EUR: publicar(lados.EUR), ZAR: publicar(lados.ZAR) },
    desactualizado: false,
    notas
  };
}
function ladoOficial(moeda, quotes, fallback, anterior) {
  const vendaQ = quotes.find((q) => q.moeda === moeda && q.tipo === "B");
  const compraQ = quotes.find((q) => q.moeda === moeda && q.tipo === "G");
  const fb = fallback?.moedas[moeda];
  const venda = vendaQ ? vendaQ.taxa : fb ? fb.venda : null;
  const compra = compraQ ? compraQ.taxa : fb ? fb.compra : null;
  const anteriorAngo = fb && (!vendaQ || !compraQ) ? {
    compra: compraQ ? null : fb.anteriorCompra,
    venda: vendaQ ? null : fb.anteriorVenda
  } : void 0;
  return fecharLado(
    compra,
    venda,
    { compra: compraQ ? "bna" : fb && compra != null ? "angocambio" : null, venda: vendaQ ? "bna" : fb && venda != null ? "angocambio" : null },
    anterior?.moedas[moeda],
    anteriorAngo
  );
}
function ladoEstimado(moeda, quotes, carta, margem, casas, anterior, baseFallback) {
  const vendaQ = quotes.find((q) => q.moeda === moeda && q.tipo === "B");
  const compraQ = quotes.find((q) => q.moeda === moeda && q.tipo === "G");
  const fb = carta?.moedas[moeda];
  const venda = vendaQ ? estimarTaxa(vendaQ.taxa, margem.venda, casas) : baseFallback?.venda != null ? estimarTaxa(baseFallback.venda, margem.venda, casas) : fb?.venda != null ? fb.venda : null;
  const compra = compraQ ? estimarTaxa(compraQ.taxa, margem.compra, casas) : baseFallback?.compra != null ? estimarTaxa(baseFallback.compra, margem.compra, casas) : fb?.compra != null ? fb.compra : null;
  const anteriorAngo = fb ? {
    compra: compraQ ? null : fb.anteriorCompra,
    venda: vendaQ ? null : fb.anteriorVenda
  } : void 0;
  return fecharLado(
    compra,
    venda,
    {
      compra: compraQ || baseFallback?.compra != null ? compra != null ? "estimativa" : null : fb?.compra != null ? "angocambio" : null,
      venda: vendaQ || baseFallback?.venda != null ? venda != null ? "estimativa" : null : fb?.venda != null ? "angocambio" : null
    },
    anterior?.moedas[moeda],
    anteriorAngo
  );
}
function fecharLado(compra, venda, de, previo, ango) {
  const atual = { compra, venda };
  return { ...atual, de, anterior: escolherAnterior(previo, ango, atual) };
}
function escolherAnterior(previo, ango, atual) {
  const compra = previo?.compra ?? ango?.compra ?? null;
  const venda = previo?.venda ?? ango?.venda ?? null;
  if (compra == null && venda == null) return void 0;
  if (compra === atual.compra && venda === atual.venda) return void 0;
  return { compra, venda };
}
function publicar(l) {
  if (!l.anterior) return { compra: l.compra, venda: l.venda };
  return { compra: l.compra, venda: l.venda, anterior: l.anterior };
}
function temValor(lados) {
  return MOEDAS.some((codigo) => lados[codigo].compra != null || lados[codigo].venda != null);
}
function origemDosLados(lados) {
  const presentes = MOEDAS.flatMap((codigo) => [lados[codigo].de.compra, lados[codigo].de.venda]).filter(
    (x) => x != null
  );
  if (presentes.length === 0) return "bna";
  return presentes.every((x) => x === presentes[0]) ? presentes[0] : "misto";
}
function dataMaisRecente(quotes) {
  const datas = quotes.map((q) => q.data).filter((d) => Boolean(d));
  return datas.sort().at(-1) ?? null;
}
function metodoDe(mercados) {
  if (mercados.every((m) => m.desactualizado)) return "cache";
  const origens = mercados.filter((m) => !m.desactualizado).map((m) => m.origem);
  const usouAngo = origens.some((o) => o === "angocambio" || o === "misto");
  const usouOficial = origens.some((o) => o === "bna" || o === "estimativa" || o === "misto");
  if (usouAngo && usouOficial) return "misto";
  if (usouAngo) return "angocambio";
  return "bna";
}
function baseMercado(id, fonte, fonteUrl) {
  const meta = MERCADO_META[id];
  return {
    id,
    nome: meta.nome,
    detalhe: meta.detalhe,
    aviso: meta.aviso,
    fonte,
    fonteUrl
  };
}
function vazio(id, notas) {
  const oficial = id === "bna";
  return {
    ...baseMercado(id, oficial ? FONTE_BNA.nome : "Estimativa com base no BNA", FONTE_BNA.url),
    origem: oficial ? "bna" : "estimativa",
    estimativa: !oficial,
    dataFonte: null,
    moedas: {
      USD: { compra: null, venda: null },
      EUR: { compra: null, venda: null },
      ZAR: { compra: null, venda: null }
    },
    desactualizado: true,
    notas
  };
}
function copiaDesactualizada(prev, motivo) {
  return {
    ...prev,
    moedas: {
      USD: { ...prev.moedas.USD },
      EUR: { ...prev.moedas.EUR },
      ZAR: { ...prev.moedas.ZAR }
    },
    aviso: MERCADO_META[prev.id].aviso,
    desactualizado: true,
    notas: [motivo]
  };
}
function impressaoTaxas(snapshot) {
  return JSON.stringify(
    snapshot.mercados.map((m) => ({
      id: m.id,
      dataFonte: m.dataFonte,
      moedas: Object.fromEntries(
        MOEDAS.map((codigo) => [codigo, { c: m.moedas[codigo].compra, v: m.moedas[codigo].venda }])
      )
    }))
  );
}
function temAlgumValor(snapshot) {
  return snapshot.mercados.some(
    (m) => MOEDAS.some((codigo) => m.moedas[codigo].compra != null || m.moedas[codigo].venda != null)
  );
}

// shared/unitransfer.ts
var UNITRANSFER_PAGINA = "https://www.unitransfer.co.ao/";
var MIN_VS_BNA = 0.5;
var MAX_VS_BNA = 3;
function parseUnitransferHtml(html) {
  if (!html || !html.includes("marquee-buy") || !html.includes("marquee-sell")) return null;
  const compra = lerBloco(html, "marquee-buy");
  const venda = lerBloco(html, "marquee-sell");
  if (!compra || !venda) return null;
  const moedas = {};
  for (const codigo of MOEDAS) {
    const c = compra[codigo];
    const v = venda[codigo];
    if (c == null || v == null) return null;
    moedas[codigo] = { compra: c, venda: v };
  }
  return moedas;
}
function casaUnitransferValida(taxas, bna) {
  for (const codigo of MOEDAS) {
    const lado = taxas[codigo];
    if (lado.compra == null || lado.venda == null) return false;
    if (lado.venda < lado.compra) return false;
    const referencia = bna?.[codigo];
    if (!plausivel(lado.compra, referencia?.compra ?? referencia?.venda ?? null)) return false;
    if (!plausivel(lado.venda, referencia?.venda ?? referencia?.compra ?? null)) return false;
  }
  return true;
}
function aplicarCasaUnitransfer(snapshot, html, lidoEm) {
  if (!html) return snapshot;
  const taxas = parseUnitransferHtml(html);
  const bna = snapshot.mercados.find((m) => m.id === "bna");
  if (!taxas || !casaUnitransferValida(taxas, bna?.moedas)) return snapshot;
  return {
    ...snapshot,
    mercados: snapshot.mercados.map((mercado) => mercado.id === "casas" ? cartaUnitransfer(taxas, lidoEm) : mercado)
  };
}
function cartaUnitransfer(taxas, lidoEm) {
  return {
    id: "casas",
    nome: "Casa de c\xE2mbio",
    detalhe: "Unitransfer",
    fonte: "Unitransfer",
    fonteUrl: UNITRANSFER_PAGINA,
    origem: "unitransfer",
    estimativa: false,
    dataFonte: lidoEm,
    moedas: {
      USD: { ...taxas.USD },
      EUR: { ...taxas.EUR },
      ZAR: { ...taxas.ZAR }
    },
    desactualizado: false,
    notas: [],
    aviso: null
  };
}
function lerBloco(html, id) {
  const re = new RegExp(`id="${id}"[\\s\\S]*?<ul>([\\s\\S]*?)</ul>`, "i");
  const bloco = re.exec(html)?.[1];
  if (!bloco) return null;
  const taxas = {};
  const linha = /1\s+(USD|EUR|ZAR)\s*=\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*AOA/gi;
  for (const encontrado of bloco.matchAll(linha)) {
    const codigo = encontrado[1].toUpperCase();
    const valor = numeroUnitransfer(encontrado[2]);
    if (valor == null) return null;
    taxas[codigo] = valor;
  }
  return taxas;
}
function numeroUnitransfer(raw) {
  const s = raw.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function plausivel(taxa, bna) {
  if (bna == null || !Number.isFinite(bna) || bna <= 0) return false;
  return taxa >= bna * MIN_VS_BNA && taxa <= bna * MAX_VS_BNA;
}

// scripts/motor-entry.ts
var SPREADS = validarSpreads(spreads_default);
export {
  SPREADS,
  aplicarCasaUnitransfer,
  estimarTaxa,
  httpComCorpo,
  impressaoTaxas,
  mensagemErro,
  montarSnapshot,
  parseAngoCambio,
  parseBnaResposta,
  parseUnitransferHtml,
  temAlgumValor
};
