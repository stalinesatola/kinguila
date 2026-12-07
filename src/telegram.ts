type ThemeParams = Record<string, string | undefined>;

type BackButton = {
  show: () => void;
  hide: () => void;
  onClick: (cb: () => void) => void;
  offClick: (cb: () => void) => void;
};

type ServerlessErro = { message?: string; type?: string; parameters?: unknown };

type TelegramWebApp = {
  ready: () => void;
  expand: () => void;
  colorScheme?: "light" | "dark";
  themeParams?: ThemeParams;
  onEvent?: (event: string, cb: () => void) => void;
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  HapticFeedback?: {
    selectionChanged: () => void;
    impactOccurred: (style: "light" | "medium" | "heavy") => void;
  };
  BackButton?: BackButton;
  Serverless?: {
    call: (nome: string, entradaOuCallback: object | ((erro: ServerlessErro | null, resultado?: unknown) => void), callback?: (erro: ServerlessErro | null, resultado?: unknown) => void) => void;
  };
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function webApp(): TelegramWebApp | undefined {
  return window.Telegram?.WebApp;
}

export function chamarTaxas(opcoes?: { refresh?: boolean }): Promise<unknown> {
  const call = webApp()?.Serverless?.call;
  if (!call) return Promise.reject(new Error("sem-serverless"));
  return new Promise((resolve, reject) => {
    const concluir = (erro: ServerlessErro | null, resultado?: unknown) => {
      if (erro) reject(erro instanceof Error ? erro : new Error(erro.message || "falha"));
      else resolve(resultado);
    };
    try {
      if (opcoes?.refresh) call("taxas", { refresh: 1 }, concluir);
      else call("taxas", concluir);
    } catch (error) {
      reject(error instanceof Error ? error : new Error("sem-serverless"));
    }
  });
}

function corCss(valor: string): string {
  const v = valor.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(v)) return v;
  if (/^[0-9a-fA-F]{6}$/.test(v)) return `#${v}`;
  return v;
}

export function aplicarTema(): void {
  const tg = webApp();
  if (!tg) return;
  const root = document.documentElement;
  root.dataset.telegram = "1";
  if (tg.colorScheme === "dark" || tg.colorScheme === "light") {
    root.dataset.scheme = tg.colorScheme;
  }
  const params = tg.themeParams ?? {};
  const mapa: Record<string, string> = {
    bg_color: "--bg",
    text_color: "--text",
    hint_color: "--hint",
    link_color: "--link",
    button_color: "--button",
    button_text_color: "--button-text",
    destructive_text_color: "--danger",
  };
  for (const [chave, cssVar] of Object.entries(mapa)) {
    const valor = params[chave];
    if (valor) root.style.setProperty(cssVar, corCss(valor));
  }
  const elev = params.section_bg_color || params.secondary_bg_color;
  if (elev) root.style.setProperty("--bg-elev", corCss(elev));
  const barra = params.bottom_bar_bg_color;
  if (barra) root.style.setProperty("--nav-bg", corCss(barra));
  else root.style.removeProperty("--nav-bg");
  const separador = params.section_separator_color;
  if (separador) root.style.setProperty("--nav-line", corCss(separador));
  else root.style.removeProperty("--nav-line");
}

export function initTelegram(): void {
  const tg = webApp();
  if (!tg) return;
  tg.ready();
  tg.expand();
  aplicarTema();
  tg.onEvent?.("themeChanged", aplicarTema);
}

export function hapticSelecao(): void {
  try {
    webApp()?.HapticFeedback?.selectionChanged();
  } catch {
    /* fora do Telegram ou cliente antigo */
  }
}

export function hapticToque(): void {
  try {
    webApp()?.HapticFeedback?.impactOccurred("light");
  } catch {
    /* fora do Telegram ou cliente antigo */
  }
}

export function abrirLigacao(evento: { preventDefault: () => void }, url: string): void {
  const openLink = webApp()?.openLink;
  if (!openLink) return;
  evento.preventDefault();
  openLink(url);
}
