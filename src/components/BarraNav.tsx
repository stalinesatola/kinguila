import type { Vista } from "../vista";
import { ORDEM_NAV, ROTULO_NAV } from "../vista";

type Props = {
  vista: Vista;
  onEscolher: (vista: Vista) => void;
};

export function BarraNav({ vista, onEscolher }: Props) {
  return (
    <nav className="nav" aria-label="Secções">
      {ORDEM_NAV.map((id) => {
        const activo = id === vista;
        const centro = id === "conversor";
        return (
          <button
            key={id}
            type="button"
            className={centro ? "nav-btn centro" : "nav-btn"}
            aria-current={activo ? "page" : undefined}
            onClick={() => onEscolher(id)}
          >
            {centro ? (
              <span className="nav-bolha">
                <Icone vista={id} />
              </span>
            ) : (
              <Icone vista={id} />
            )}
            <span className="nav-legenda">{ROTULO_NAV[id]}</span>
          </button>
        );
      })}
    </nav>
  );
}

function Icone({ vista }: { vista: Vista }) {
  const comum = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  if (vista === "bna") {
    return (
      <svg {...comum}>
        <path d="M4 10.5 12 4l8 6.5" />
        <path d="M6 10.5V19h12v-8.5" />
        <path d="M10 19v-4h4v4" />
      </svg>
    );
  }
  if (vista === "kinguila") {
    return (
      <svg {...comum}>
        <path d="M4 17.5h16" />
        <path d="M6 12h12" />
        <path d="M8.5 6.5h7" />
      </svg>
    );
  }
  if (vista === "bancos") {
    return (
      <svg {...comum}>
        <path d="M4 20h16" />
        <path d="M6 20V10h12v10" />
        <path d="M10 10V6h4v4" />
        <path d="M9 14h.01M12 14h.01M15 14h.01" />
      </svg>
    );
  }
  if (vista === "conversor") {
    return (
      <svg {...comum}>
        <path d="M7 8h10" />
        <path d="M14 5.5 17 8l-3 2.5" />
        <path d="M17 16H7" />
        <path d="M10 13.5 7 16l3 2.5" />
      </svg>
    );
  }
  if (vista === "casas") {
    return (
      <svg {...comum}>
        <path d="M7 3.5h10v17l-2.2-1.4L12 20.5l-2.8-1.4L7 20.5z" />
        <path d="M9.5 8h5" />
        <path d="M9.5 11.5h5" />
        <path d="M9.5 15h3.2" />
      </svg>
    );
  }
  return (
    <svg {...comum}>
      <rect x="8" y="3.5" width="8" height="17" rx="2" />
      <path d="M11 18h2" />
    </svg>
  );
}
