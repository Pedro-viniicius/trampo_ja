import type { Feather } from '@expo/vector-icons';
import {
  type ComponentProps,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { AccessibilityInfo, type ViewStyle } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { cores } from '../tema/tokens';

/** Ícones do app: só Feather (D53), traço de 2 px. */
export type NomeDeIcone = ComponentProps<typeof Feather>['name'];

/** Gradiente a 135° (`anguloDoGradiente`): do canto de cima à esquerda ao de baixo à direita. */
export const pontosDoGradiente = {
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
} as const;

/** Opacidade do véu atrás de folha e diálogo (tinta 900 a 50%). */
export const OPACIDADE_DO_VEU = 0.5;

/** Anel de foco: 2 px com 2 px de afastamento (spec, token color-focus). */
export const estiloDeFoco: ViewStyle = {
  outlineWidth: 2,
  outlineOffset: 2,
  outlineColor: cores.foco,
  outlineStyle: 'solid',
};

export function useFoco(): {
  focado: boolean;
  aoFocar: () => void;
  aoDesfocar: () => void;
} {
  const [focado, setFocado] = useState(false);
  const aoFocar = useCallback(() => setFocado(true), []);
  const aoDesfocar = useCallback(() => setFocado(false), []);
  return { focado, aoFocar, aoDesfocar };
}

/**
 * Espera antes de levar o foco ao elemento: no Android o foco imediato se perde
 * enquanto a tela monta e anima, e o leitor volta ao primeiro elemento.
 */
export const ATRASO_DO_FOCO_MS = 500;

/**
 * Leva o foco do leitor de tela ao elemento quando `ativo` passa a valer (ao
 * montar, se já vale) e de novo a cada `chave` nova enquanto vale (ex.: outro erro).
 */
export function useFocarQuando(
  ref: RefObject<unknown>,
  ativo: boolean,
  chave: unknown = null,
): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `chave` nova (ex.: outro erro) repete o foco de propósito.
  useEffect(() => {
    if (!ativo || !ref.current) return;
    const espera = setTimeout(() => {
      // API atual do RN (`setAccessibilityFocus` + `findNodeHandle` está obsoleta).
      if (ref.current) {
        AccessibilityInfo.sendAccessibilityEvent(ref.current as never, 'focus');
      }
    }, ATRASO_DO_FOCO_MS);
    return () => clearTimeout(espera);
  }, [ativo, chave, ref]);
}

/** Segue a preferência "reduzir animações" do sistema. */
export function useReduzirMovimento(): boolean {
  const [reduzir, setReduzir] = useState(false);

  useEffect(() => {
    let ativo = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((valor) => {
        if (ativo) setReduzir(valor);
      })
      .catch(() => undefined);
    const assinatura = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduzir,
    );
    return () => {
      ativo = false;
      assinatura.remove();
    };
  }, []);

  return reduzir;
}

/** Margens seguras sem exigir o provider (zeros quando não há). */
export function useMargensSeguras(): {
  top: number;
  bottom: number;
  left: number;
  right: number;
} {
  const margens = useContext(SafeAreaInsetsContext);
  return margens ?? { top: 0, bottom: 0, left: 0, right: 0 };
}

const ZWJ = '‍';

/** Conta pontos de código (como `[...t].length` e a API), não unidades UTF-16. */
export function contarPontosDeCodigo(texto: string): number {
  let n = 0;
  for (const _ of texto) n += 1;
  return n;
}

/**
 * Corta em no máximo `limite` pontos de código, nunca no meio de um par
 * substituto (um emoji conta 1). Se o corte deixar um ZWJ solto no fim
 * (família cortada), o ZWJ também sai.
 */
export function cortarEmPontosDeCodigo(texto: string, limite: number): string {
  const max = Math.max(0, Math.floor(limite));
  const pontos = Array.from(texto);
  if (pontos.length <= max) return texto;
  const cortado = pontos.slice(0, max);
  while (cortado.length > 0 && cortado[cortado.length - 1] === ZWJ) {
    cortado.pop();
  }
  return cortado.join('');
}
