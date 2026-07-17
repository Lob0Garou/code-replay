import { useEffect } from 'react';

import {
  calcularScrollCentralizado,
  resolverComportamentoScroll,
} from '../../../../src/shared/scroll-position.ts';

import type { RefObject } from 'react';

type Faixa = [number, number];

function linhaEstaNasFaixas(linha: number, faixas: Faixa[]): boolean {
  return faixas.some(([inicio, fim]) => linha >= inicio && linha <= fim);
}

export function useScrollToHighlight(
  containerRef: RefObject<HTMLDivElement | null>,
  chave: string,
  faixas: Faixa[],
  pronto: boolean,
) {
  useEffect(() => {
    const container = containerRef.current;

    if (!pronto || !container || faixas.length === 0) {
      return;
    }

    const elementosComFlash = new Set<HTMLElement>();
    let timeout: number | null = null;

    function removerFlash() {
      for (const elemento of elementosComFlash) {
        elemento.classList.remove('linha-flash');
      }

      elementosComFlash.clear();
    }

    const frame = requestAnimationFrame(() => {
      const elementosRenderizados = Array.from(
        container.querySelectorAll<HTMLElement>('[data-highlight-line]'),
      );
      const primeiraLinha = elementosRenderizados.find(
        (elemento) => Number(elemento.dataset.highlightLine) === faixas[0][0],
      );
      const elementosDestacados = [
        ...new Set(
          elementosRenderizados.filter((elemento) =>
            linhaEstaNasFaixas(Number(elemento.dataset.highlightLine), faixas),
          ),
        ),
      ];

      if (primeiraLinha) {
        const offsetNoContainer =
          primeiraLinha.getBoundingClientRect().top -
          container.getBoundingClientRect().top +
          container.scrollTop;
        const top = calcularScrollCentralizado(
          offsetNoContainer,
          container.clientHeight,
          primeiraLinha.offsetHeight,
        );
        const reduzirMovimento = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        ).matches;

        container.scrollTo({
          top,
          behavior: resolverComportamentoScroll(reduzirMovimento),
        });
      }

      for (const elemento of elementosDestacados) {
        elemento.classList.remove('linha-flash');
      }

      if (elementosDestacados.length > 0) {
        void container.offsetWidth;

        for (const elemento of elementosDestacados) {
          elemento.classList.add('linha-flash');
          elementosComFlash.add(elemento);
        }

        timeout = window.setTimeout(removerFlash, 1_300);
      }
    });

    return () => {
      cancelAnimationFrame(frame);

      if (timeout !== null) {
        window.clearTimeout(timeout);
      }

      removerFlash();
    };
  }, [containerRef, chave, faixas, pronto]);
}
