import { useState } from "react";

import { converter, parseMontante, taxaDaIntencao } from "../../shared/converter";
import type { MercadoId, MercadoSnapshot, MoedaCodigo } from "../../shared/tipos";
import { formatMontanteAO, formatNumeroAO } from "../format";
import { hapticSelecao } from "../telegram";
import { ROTULO_NAV } from "../vista";

type Props = {
  mercados: MercadoSnapshot[];
  mercadoId: MercadoId;
  onMercado: (id: MercadoId) => void;
};

const MOEDAS: MoedaCodigo[] = ["USD", "EUR", "ZAR"];
const FONTES: MercadoId[] = ["bna", "kinguila", "bancos", "casas", "digital"];

export function Conversor({ mercados, mercadoId, onMercado }: Props) {
  const [moeda, setMoeda] = useState<MoedaCodigo>("USD");
  const [kwanzaParaMoeda, setKwanzaParaMoeda] = useState(true);
  const [texto, setTexto] = useState("1000");

  const mercado = mercados.find((m) => m.id === mercadoId) ?? mercados[0];
  const intencao = kwanzaParaMoeda ? "comprar" : "vender";
  const ladoTaxa = intencao === "comprar" ? "venda" : "compra";
  const taxa = mercado ? taxaDaIntencao(mercado.moedas[moeda], intencao) : null;
  const montante = parseMontante(texto);
  const de = kwanzaParaMoeda ? "AOA" : moeda;
  const para = kwanzaParaMoeda ? moeda : "AOA";
  const valor = mercado && taxa != null && montante != null ? converter(montante, de, para, taxa) : null;
  const origem = kwanzaParaMoeda ? "Kz" : moeda;
  const destino = kwanzaParaMoeda ? moeda : "Kz";

  return (
    <section className="conversor" aria-label="Conversor">
      <h2>Conversor</h2>
      <p className="explicacao">
        {kwanzaParaMoeda
          ? `Kz → ${moeda} usa a taxa de venda.`
          : `${moeda} → Kz usa a taxa de compra.`}
      </p>

      <label className="campo" htmlFor="montante">
        Montante
        <input
          id="montante"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      </label>

      <fieldset>
        <legend>Moeda</legend>
        <div className="segmentos" role="group" aria-label="Moeda">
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
        <legend>Sentido</legend>
        <div className="troca">
          <div className="troca-caixa">
            <span>De</span>
            <strong>{origem}</strong>
          </div>
          <button
            type="button"
            className="troca-botao"
            aria-label={`Trocar sentido. Agora de ${origem} para ${destino}`}
            onClick={() => {
              hapticSelecao();
              setKwanzaParaMoeda((v) => !v);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 8h10M14 5.5 17 8l-3 2.5M17 16H7M10 13.5 7 16l3 2.5" />
            </svg>
          </button>
          <div className="troca-caixa">
            <span>Para</span>
            <strong>{destino}</strong>
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>Fonte</legend>
        <div className="segmentos fontes" role="group" aria-label="Fonte da taxa">
          {FONTES.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === mercadoId}
              onClick={() => {
                hapticSelecao();
                onMercado(id);
              }}
            >
              {ROTULO_NAV[id]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="resultado" aria-live="polite">
        {valor != null && taxa != null ? (
          <>
            <span className="rotulo-resultado">Resultado</span>
            <strong>{formatMontanteAO(valor, para)}</strong>
            <p>
              1 {moeda} = {formatNumeroAO(taxa)} Kz · {ladoTaxa} · {mercado?.nome}
            </p>
          </>
        ) : (
          <p>{montante == null ? "Indique um montante." : "Sem taxa para esta combinação."}</p>
        )}
      </div>
    </section>
  );
}
