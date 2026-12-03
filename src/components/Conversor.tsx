import { useState } from "react";

import { converter, parseMontante } from "../../shared/converter";
import type { MercadoId, MercadoSnapshot, MoedaCodigo } from "../../shared/tipos";
import { formatKz, formatResultado } from "../format";
import { hapticSelecao } from "../telegram";

type Props = {
  mercados: MercadoSnapshot[];
  mercadoId: MercadoId;
  onMercado: (id: MercadoId) => void;
  onVoltar: () => void;
};

type LadoTaxa = "compra" | "venda";

const MOEDAS: MoedaCodigo[] = ["USD", "EUR", "ZAR"];

export function Conversor({ mercados, mercadoId, onMercado, onVoltar }: Props) {
  const [moeda, setMoeda] = useState<MoedaCodigo>("USD");
  const [ladoTaxa, setLadoTaxa] = useState<LadoTaxa>("venda");
  const [kwanzaParaMoeda, setKwanzaParaMoeda] = useState(true);
  const [texto, setTexto] = useState("1000");

  const mercado = mercados.find((m) => m.id === mercadoId) ?? mercados[0];
  const bruto = mercado?.moedas[moeda][ladoTaxa];
  const taxa = bruto != null && bruto > 0 ? bruto : null;
  const montante = parseMontante(texto);
  const de = kwanzaParaMoeda ? "AOA" : moeda;
  const para = kwanzaParaMoeda ? moeda : "AOA";
  const valor = mercado && taxa != null && montante != null ? converter(montante, de, para, taxa) : null;
  const nomeDestino = moeda === "USD" ? "dólares" : moeda === "EUR" ? "euros" : "randes";

  return (
    <section className="conversor" aria-label="Conversor">
      <button type="button" className="botao secundario voltar" onClick={onVoltar}>
        Voltar às taxas
      </button>
      <h2>Conversor</h2>
      <p className="explicacao">
        A venda é a taxa para comprar {nomeDestino}. A compra é a taxa para os vender. O resultado é indicativo.
      </p>

      <fieldset>
        <legend>Mercado</legend>
        <div className="segmentos">
          {mercados.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={m.id === mercadoId}
              onClick={() => {
                hapticSelecao();
                onMercado(m.id);
              }}
            >
              {m.nome}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Moeda</legend>
        <div className="segmentos">
          {MOEDAS.map((codigo) => (
            <button
              key={codigo}
              type="button"
              aria-pressed={codigo === moeda}
              onClick={() => {
                hapticSelecao();
                setMoeda(codigo);
              }}
            >
              {codigo}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Taxa</legend>
        <div className="segmentos">
          <button
            type="button"
            aria-pressed={ladoTaxa === "venda"}
            onClick={() => {
              hapticSelecao();
              setLadoTaxa("venda");
            }}
          >
            Venda
          </button>
          <button
            type="button"
            aria-pressed={ladoTaxa === "compra"}
            onClick={() => {
              hapticSelecao();
              setLadoTaxa("compra");
            }}
          >
            Compra
          </button>
        </div>
      </fieldset>

      <fieldset>
        <legend>Sentido</legend>
        <div className="segmentos">
          <button
            type="button"
            aria-pressed={kwanzaParaMoeda}
            onClick={() => {
              hapticSelecao();
              setKwanzaParaMoeda(true);
            }}
          >
            Kz → {moeda}
          </button>
          <button
            type="button"
            aria-pressed={!kwanzaParaMoeda}
            onClick={() => {
              hapticSelecao();
              setKwanzaParaMoeda(false);
            }}
          >
            {moeda} → Kz
          </button>
        </div>
      </fieldset>

      <label className="campo" htmlFor="montante">
        Montante
        <input
          id="montante"
          inputMode="decimal"
          autoComplete="off"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      </label>

      <div className="resultado" aria-live="polite">
        {valor != null && taxa != null ? (
          <>
            <span className="rotulo-resultado">Resultado indicativo</span>
            <strong>{formatResultado(valor, para)}</strong>
            <p>
              1 {moeda} = {formatKz(taxa)} · taxa de {ladoTaxa} · {mercado?.nome}
            </p>
          </>
        ) : (
          <p>{montante == null ? "Indique um montante." : "Sem taxa para esta combinação."}</p>
        )}
      </div>
    </section>
  );
}
