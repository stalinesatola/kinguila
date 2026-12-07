import { taxaDoLado } from "../../shared/converter";
import type { MercadoSnapshot, MoedaCodigo } from "../../shared/tipos";
import { formatDelta, formatQuando, formatTaxa } from "../format";
import { abrirLigacao } from "../telegram";

const MOEDAS: MoedaCodigo[] = ["USD", "EUR", "ZAR"];

type Props = {
  mercado: MercadoSnapshot;
};

export function MercadoCard({ mercado }: Props) {
  return (
    <article className="cartao cheio" data-id={mercado.id}>
      <header className="cartao-topo">
        <div>
          <h2>{mercado.nome}</h2>
          <p>{mercado.detalhe}</p>
        </div>
        <span className="selos">
          {mercado.estimativa ? <span className="chip estimativa">Estimativa com base no BNA</span> : null}
          {mercado.origem === "angocambio" ? <span className="chip fallback">Fonte: AngoCâmbio</span> : null}
          {mercado.origem === "misto" ? <span className="chip estimativa">Estimativa e AngoCâmbio</span> : null}
          {mercado.origem === "unitransfer" ? <span className="chip real">Taxas reais da Unitransfer</span> : null}
          {mercado.desactualizado ? <span className="chip">Desactualizado</span> : null}
        </span>
      </header>

      {mercado.aviso ? <p className="aviso-cartao">{mercado.aviso}</p> : null}

      <table className="tabela-taxas">
        <caption>Valores em kwanzas (Kz)</caption>
        <thead>
          <tr>
            <th scope="col">Moeda</th>
            <th scope="col">Compra</th>
            <th scope="col">Venda</th>
          </tr>
        </thead>
        <tbody>
          {MOEDAS.map((codigo) => {
            const compra = taxaDoLado(mercado.moedas[codigo], "compra");
            const venda = taxaDoLado(mercado.moedas[codigo], "venda");
            const spread = compra != null && venda != null ? Math.abs(venda - compra) : null;
            return (
              <tr key={codigo}>
                <th scope="row">
                  {codigo}
                  {spread != null && spread >= 0.005 ? (
                    <span className="spread">spread {formatTaxa(spread)}</span>
                  ) : null}
                </th>
                <td>
                  <span className="valor">{formatTaxa(compra)}</span>
                  <Delta atual={compra} anterior={mercado.moedas[codigo].anterior?.compra} />
                </td>
                <td>
                  <span className="valor">{formatTaxa(venda)}</span>
                  <Delta atual={venda} anterior={mercado.moedas[codigo].anterior?.venda} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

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
    </article>
  );
}

function Delta({ atual, anterior }: { atual: number | null; anterior?: number | null }) {
  const texto = formatDelta(atual, anterior ?? null);
  if (!texto) return null;
  return <span className="delta">{texto}</span>;
}
