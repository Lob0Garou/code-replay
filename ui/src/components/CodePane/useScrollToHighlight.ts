import { useEffect } from 'react';

import type { RefObject } from 'react';

type Faixa = [number, number];

function linhasDaFaixa(faixas: Faixa[]): number[] {
  return faixas.flatMap(([inicio, fim]) =>
    Array.from({ length: fim - inicio + 1 }, (_valor, indice) => inicio + indice),
  );
}

export function useScrollToHighlight(
  containerRef: RefObject<HTMLDivElement | null>,
  chave: string,
  faixas: Faixa[],
) {
  useEffect(() => {
    const container = containerRef.current;

    if (!container || faixas.length === 0) {
      return;
    }

    const linhas = linhasDaFaixa(faixas);
    const primeiraLinha = container.querySelector<HTMLElement>(
      `[data-highlight-line="${faixas[0][0]}"]`,
    );

    const frame = requestAnimationFrame(() => {
      primeiraLinha?.scrollIntoView({ behavior: 'smooth', block: 'center' });

      for (const linha of linhas) {
        const elemento = container.querySelector<HTMLElement>(`[data-highlight-line="${linha}"]`);
        elemento?.classList.remove('linha-flash');
        void elemento?.offsetWidth;
        elemento?.classList.add('linha-flash');
      }
    });

    const timeout = window.setTimeout(() => {
      for (const linha of linhas) {
        container
          .querySelector<HTMLElement>(`[data-highlight-line="${linha}"]`)
          ?.classList.remove('linha-flash');
      }
    }, 1_300);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
    };
  }, [containerRef, chave, faixas]);
}
