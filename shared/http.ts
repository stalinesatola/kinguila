/** 2xx, incluindo o 201 Created que a AngoCâmbio devolve com JSON válido. */
export function httpComCorpo(status: number): boolean {
  return status >= 200 && status < 300;
}

export function mensagemErro(error: unknown): string {
  const texto = error instanceof Error && error.message ? error.message : "erro desconhecido";
  return texto.replace(/\s+/g, " ").slice(0, 180);
}
