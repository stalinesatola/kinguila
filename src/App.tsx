import { useEffect, useState } from "react";

import type { MercadoId, Snapshot } from "../shared/tipos";
import { estadoBna } from "./bnaEstado";
import { carregarTaxas } from "./carregar";
import { BarraNav } from "./components/BarraNav";
import { Conversor } from "./components/Conversor";
import { MercadoCard } from "./components/MercadoCard";
import { formatQuando } from "./format";
import { abrirLigacao, chamarTaxas, hapticSelecao, hapticToque, initTelegram, webApp } from "./telegram";
import {
  armazenamentoLocal,
  guardarFonte,
  guardarVista,
  lerFonte,
  lerVista,
  type Vista,
} from "./vista";

export function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aCarregar, setACarregar] = useState(true);
  const [aActualizar, setAActualizar] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [vista, setVista] = useState<Vista>(() => lerVista(armazenamentoLocal()));
  const [fonteId, setFonteId] = useState<MercadoId>(() => lerFonte(armazenamentoLocal()));
  const [historico, setHistorico] = useState<Vista[]>([]);

  useEffect(() => {
    initTelegram();
  }, []);

  useEffect(() => {
    const botao = webApp()?.BackButton;
    if (!botao) return;
    if (historico.length === 0) {
      botao.hide();
      return;
    }
    const voltar = () => {
      const anterior = historico[historico.length - 1];
      if (!anterior) return;
      setHistorico((pilha) => pilha.slice(0, -1));
      setVista(anterior);
      guardarVista(armazenamentoLocal(), anterior);
      hapticSelecao();
    };
    botao.show();
    botao.onClick(voltar);
    return () => {
      botao.offClick(voltar);
      botao.hide();
    };
  }, [historico]);

  useEffect(() => {
    const ctrl = new AbortController();
    setACarregar(true);
    const chamar = webApp()?.Serverless?.call ? chamarTaxas : undefined;
    carregarTaxas({ baseUrl: import.meta.env.BASE_URL, signal: ctrl.signal, chamar })
      .then(({ snapshot: dados }) => {
        if (ctrl.signal.aborted) return;
        setSnapshot(dados);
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

  function irPara(proxima: Vista) {
    if (proxima === vista) return;
    hapticSelecao();
    setHistorico((pilha) => [...pilha, vista].slice(-12));
    setVista(proxima);
    guardarVista(armazenamentoLocal(), proxima);
    if (proxima === "conversor" && vista !== "conversor") {
      setFonteId(vista);
      guardarFonte(armazenamentoLocal(), vista);
    }
  }

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [toast]);

  async function actualizar() {
    if (aActualizar) return;
    hapticToque();
    setAActualizar(true);
    setToast(null);
    try {
      const chamar = webApp()?.Serverless?.call ? () => chamarTaxas({ refresh: true }) : undefined;
      const { snapshot: dados } = await carregarTaxas({
        baseUrl: import.meta.env.BASE_URL,
        refresh: true,
        chamar,
      });
      setSnapshot(dados);
      setErro(null);
    } catch {
      setToast("Não foi possível actualizar. A mostrar os valores anteriores.");
    } finally {
      setAActualizar(false);
    }
  }

  function escolherFonte(id: MercadoId) {
    setFonteId(id);
    guardarFonte(armazenamentoLocal(), id);
  }

  const aviso = snapshot ? avisoActualizacao(snapshot) : null;
  const mercado = vista === "conversor" ? null : snapshot?.mercados.find((m) => m.id === vista) ?? null;
  const bna = snapshot?.mercados.find((m) => m.id === "bna");
  const estado = snapshot ? estadoBna(bna?.dataFonte) : null;
  const aGirar = aActualizar || (aCarregar && !snapshot);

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

      <div className="conteudo">
        <div className="cabeca-taxas">
          <p className="quando">
            {snapshot
              ? `Actualizado em ${formatQuando(snapshot.actualizadoEm)} (Luanda)`
              : "Taxas de compra e venda"}
          </p>
          <button
            type="button"
            className="actualizar"
            onClick={() => void actualizar()}
            disabled={aGirar}
            aria-busy={aGirar}
          >
            <svg viewBox="0 0 24 24" className={aActualizar ? "gira" : undefined} aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.3-5.6" />
              <path d="M20 4.5V9h-4.5" />
            </svg>
            Atualizar
          </button>
        </div>
        {estado ? (
          <p className={`estado-bna ${estado.tipo}`} role="status">
            {estado.texto}
          </p>
        ) : null}
        {aviso ? (
          <p className="banner" role="status">
            {aviso}
          </p>
        ) : null}

        {vista === "conversor" ? (
          snapshot ? (
            <Conversor mercados={snapshot.mercados} mercadoId={fonteId} onMercado={escolherFonte} />
          ) : (
            <EstadoCarregamento aCarregar={aCarregar} erro={erro} onTentar={() => setTentativa((n) => n + 1)} />
          )
        ) : (
          <>
            {aCarregar && !snapshot ? <EstadoCarregamento aCarregar erro={null} onTentar={() => undefined} /> : null}
            {erro && !aCarregar && !snapshot ? (
              <EstadoCarregamento aCarregar={false} erro={erro} onTentar={() => setTentativa((n) => n + 1)} />
            ) : null}
            {mercado ? <MercadoCard mercado={mercado} /> : null}
          </>
        )}

        <footer className="rodape">
          <p>
            <a href="https://t.me/kinguilabot" onClick={(e) => abrirLigacao(e, "https://t.me/kinguilabot")}>
              @kinguilabot
            </a>
          </p>
        </footer>
      </div>

      <BarraNav vista={vista} onEscolher={irPara} />
      {toast ? (
        <p className="toast" role="alert">
          {toast}
        </p>
      ) : null}
    </main>
  );
}

function EstadoCarregamento({
  aCarregar,
  erro,
  onTentar,
}: {
  aCarregar: boolean;
  erro: string | null;
  onTentar: () => void;
}) {
  if (aCarregar) {
    return (
      <>
        <p className="sub" role="status">
          A carregar taxas…
        </p>
        <div className="esqueleto" aria-hidden="true" />
      </>
    );
  }
  if (!erro) return null;
  return (
    <div className="banner" role="alert">
      <p>{erro}</p>
      <button type="button" className="botao" onClick={onTentar}>
        Tentar de novo
      </button>
    </div>
  );
}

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
