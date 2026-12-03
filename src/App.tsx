import { useEffect, useState } from "react";

import { AVISO_LEGAL, type MercadoId, type Snapshot } from "../shared/tipos";
import { carregarTaxas, type ViaTaxas } from "./carregar";
import { Conversor } from "./components/Conversor";
import { MercadoCard } from "./components/MercadoCard";
import { formatQuando } from "./format";
import { abrirLigacao, chamarTaxas, hapticToque, initTelegram, webApp } from "./telegram";

type Ecra = "taxas" | "conversor";

export function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aCarregar, setACarregar] = useState(true);
  const [tentativa, setTentativa] = useState(0);
  const [ecra, setEcra] = useState<Ecra>("taxas");
  const [mercadoId, setMercadoId] = useState<MercadoId>("bna");
  const [via, setVia] = useState<ViaTaxas | null>(null);

  useEffect(() => {
    initTelegram();
  }, []);

  useEffect(() => {
    const tg = webApp();
    const botao = tg?.BackButton;
    if (!botao) return;
    const voltar = () => setEcra("taxas");
    if (ecra === "conversor") {
      botao.show();
      botao.onClick(voltar);
      return () => {
        botao.offClick(voltar);
        botao.hide();
      };
    }
    botao.hide();
  }, [ecra]);

  useEffect(() => {
    const ctrl = new AbortController();
    setACarregar(true);
    const chamar = webApp()?.Serverless?.call ? chamarTaxas : undefined;
    carregarTaxas({ baseUrl: import.meta.env.BASE_URL, signal: ctrl.signal, chamar })
      .then(({ snapshot: dados, via: origem }) => {
        if (ctrl.signal.aborted) return;
        setSnapshot(dados);
        setVia(origem);
        setErro(null);
      })
      .catch((error: unknown) => {
        if (ctrl.signal.aborted) return;
        const formato = error instanceof Error && error.message === "formato";
        setErro(
          formato
            ? "O ficheiro de taxas está num formato desconhecido."
            : "Não foi possível carregar as taxas.",
        );
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setACarregar(false);
      });
    return () => ctrl.abort();
  }, [tentativa]);

  function avisoActualizacao(snapshot: Snapshot): string | null {
  if (snapshot.mercados.some((m) => m.desactualizado)) {
    return "Não foi possível actualizar. A mostrar o último valor guardado.";
  }
  if (snapshot.metodo === "angocambio" || snapshot.metodo === "misto") {
    const detalhe = snapshot.erros
      .map((e) => `${e.fonte === "bna" ? "BNA" : "AngoCâmbio"}: ${e.mensagem}`)
      .join(" ");
    return `Parte da leitura oficial falhou. ${detalhe} Onde o BNA não respondeu, a fonte indicada é a AngoCâmbio.`.replace(
      /\s+/g,
      " ",
    );
  }
  return null;
}

function abrirConversor(id: MercadoId) {
    setMercadoId(id);
    setEcra("conversor");
    hapticToque();
  }

  const aviso = snapshot ? avisoActualizacao(snapshot) : null;

  return (
    <main className="pagina">
      <header className="marca">
        <svg viewBox="0 0 42 42" aria-hidden="true">
          <rect width="42" height="42" rx="12" fill="#1e4d34" />
          <path d="M12 27.5h18M14 21h14M16.5 14.5h9" stroke="#f6e7bf" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <div>
          <h1>Kinguila</h1>
          <p>Câmbio em Angola</p>
        </div>
      </header>

      {ecra === "taxas" ? (
        <>
          <p className="quando">
            {snapshot
              ? `Actualizado em ${formatQuando(snapshot.actualizadoEm)} (Luanda)`
              : "Taxas de compra e venda"}
          </p>
          <p className="sub">
            USD, EUR e ZAR.
            {via === "telegram"
              ? " Lidas no Telegram; a cache renova se tiver mais de uma hora."
              : " Pré-visualização a partir do ficheiro publicado."}
          </p>

          {aviso ? (
            <p className="banner" role="status">
              {aviso}
            </p>
          ) : null}

          {aCarregar && !snapshot ? (
            <>
              <p className="sub" role="status">
                A carregar taxas…
              </p>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="esqueleto" aria-hidden="true" />
              ))}
            </>
          ) : null}

          {erro && !aCarregar ? (
            <div className="banner" role="alert">
              <p>{erro}</p>
              <button type="button" className="botao" onClick={() => setTentativa((n) => n + 1)}>
                Tentar de novo
              </button>
            </div>
          ) : null}

          {snapshot?.mercados.map((mercado) => (
            <MercadoCard key={mercado.id} mercado={mercado} onConverter={abrirConversor} />
          ))}

          {snapshot ? (
            <button type="button" className="botao principal" onClick={() => abrirConversor(mercadoId)}>
              Converter
            </button>
          ) : null}
        </>
      ) : snapshot ? (
        <Conversor
          mercados={snapshot.mercados}
          mercadoId={mercadoId}
          onMercado={setMercadoId}
          onVoltar={() => setEcra("taxas")}
        />
      ) : null}

      <footer className="aviso-legal">
        <p>{AVISO_LEGAL}</p>
        <p>
          <a href="https://t.me/kinguilabot" onClick={(e) => abrirLigacao(e, "https://t.me/kinguilabot")}>
            @kinguilabot
          </a>
        </p>
      </footer>
    </main>
  );
}
