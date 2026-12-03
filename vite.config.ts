import { cpSync, existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vitest/config";

function basePublica(): string {
  const raw = process.env.VITE_BASE?.trim();
  if (!raw || raw === "/") return "/";
  const comBarra = raw.startsWith("/") ? raw : `/${raw}`;
  return comBarra.endsWith("/") ? comBarra : `${comBarra}/`;
}

function servirDados(): Plugin {
  const pasta = path.resolve("data");
  const middleware = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => {
    const url = (req.url ?? "").split("?")[0] ?? "";
    const base = basePublica();
    const marcador = `${base === "/" ? "" : base.replace(/\/$/, "")}/data/`;
    if (!url.startsWith(marcador)) {
      next();
      return;
    }
    const rel = decodeURIComponent(url.slice(marcador.length));
    if (!rel || rel.includes("\0")) {
      next();
      return;
    }
    const ficheiro = path.resolve(pasta, rel);
    const dentro = ficheiro === pasta || ficheiro.startsWith(`${pasta}${path.sep}`);
    if (!dentro || !existsSync(ficheiro) || !statSync(ficheiro).isFile()) {
      next();
      return;
    }
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-cache");
    res.end(readFileSync(ficheiro));
  };

  return {
    name: "servir-dados",
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
    closeBundle() {
      if (!existsSync(pasta)) return;
      cpSync(pasta, path.resolve("dist/data"), { recursive: true });
    },
  };
}

export default defineConfig({
  base: basePublica(),
  plugins: [react(), servirDados()],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
