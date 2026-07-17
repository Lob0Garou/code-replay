export function calcularScrollCentralizado(
  offsetTop: number,
  containerHeight: number,
  lineHeight: number,
): number {
  return Math.max(0, offsetTop - containerHeight / 2 + lineHeight / 2);
}

export function resolverComportamentoScroll(reduzirMovimento: boolean): 'auto' | 'smooth' {
  return reduzirMovimento ? 'auto' : 'smooth';
}
