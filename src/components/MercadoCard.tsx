import type { MercadoId, MercadoSnapshot, MoedaCodigo } from "../../shared/tipos";
import { formatDelta, formatKz, formatQuando } from "../format";
import { abrirLigacao } from "../telegram";

const MOEDAS: MoedaCodigo[] = ["USD", "EUR", "ZAR"];

type Props = {
  mercado: MercadoSnapshot;
  onConverter: (id: MercadoId) => void;
};

export function MercadoCard({ mercado, onConverter }: Props) {
  return (
    <article className="cartao" data-id={mercado.id}>
      <header className="cartao-topo">
        <div>
          <h2>{mercado.nome}</h2>
          <p>{mercado.detalhe}</p>
        </div>
        <span className="selos">
          {mercado.estimativa ? <span className="chip estimativa">Estimativa com base no BNA</span> : null}
          {mercado.origem === "angocambio" ? <span className="chip fallback">Fonte: AngoCâmbio</span> : null}
          {mercado.origem === "misto" ? <span className="chip estimativa">Estimativa e AngoCâmbio</span> : null}
          {mercado.desactualizado ? <span className="chip">Desactualizado</span> : null}
        </span>
      </header>

      {mercado.aviso ? <p className="aviso-cartao">{mercado.aviso}</p> : null}

      <div className="pares">
        {MOEDAS.map((codigo) => {
          const lado = mercado.moedas[codigo];
          const spread =
            lado.compra != null && lado.venda != null ? Math.abs(lado.venda - lado.compra) : null;
          return (
            <section key={codigo} className="par" aria-label={codigo}>
              <h3>{codigo}</h3>
              <p className="linha-taxa">
                <span className="rotulo">Venda</span>
                <span className="valor">
                  {formatKz(lado.venda)}
                  <Delta atual={lado.venda} anterior={lado.anterior?.venda} />
                </span>
              </p>
              <p className="linha-taxa">
                <span className="rotulo">Compra</span>
                <span className="valor">
                  {formatKz(lado.compra)}
                  <Delta atual={lado.compra} anterior={lado.anterior?.compra} />
                </span>
              </p>
              {spread != null && spread >= 0.0001 ? (
                <p className="spread">Spread {formatKz(spread)}</p>
              ) : null}
            </section>
          );
        })}
      </div>

      {mercado.notas.map((nota) => (
        <p key={nota} className="nota">
          {nota}
        </p>
      ))}

      <p className="meta">
        <span>
          Fonte:{" "}
          <a href={mercado.fonteUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => abrirLigacao(e, mercado.fonteUrl)}>
            {mercado.fonte}
          </a>
          {mercado.dataFonte ? ` · ${formatQuando(mercado.dataFonte)}` : ""}
        </span>
      </p>

      <button
        type="button"
        className="botao secundario"
        onClick={() => onConverter(mercado.id)}
      >
        Converter com esta taxa
      </button>
    </article>
  );
}

function Delta({ atual, anterior }: { atual: number | null; anterior?: number | null }) {
  const texto = formatDelta(atual, anterior ?? null);
  if (!texto) return null;
  return <span className="delta">{texto}</span>;
}
