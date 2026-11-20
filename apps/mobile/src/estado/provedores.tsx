import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { FuncaoFetch } from '../api/cliente';
import type { ArmazenamentoDeToken } from './armazenamento-token';
import {
  criarLoginGoogleNativo,
  LOGIN_GOOGLE_INDISPONIVEL,
  type LoginGoogle,
  LoginGoogleProvider,
} from './login-google';
import { type ArmazenamentoDoModo, ModoProvider } from './modo';
import { SessaoProvider } from './sessao';

export interface PropsDosProvedores {
  readonly armazenamento: ArmazenamentoDeToken;
  /** Onde o modo de navegação fica gravado (ADR-010). */
  readonly armazenamentoDoModo: ArmazenamentoDoModo;
  readonly queryClient: QueryClient;
  /** Padrão: `globalThis.fetch`. Os testes passam o fake. */
  readonly fetch?: FuncaoFetch;
  /** Padrão: `urlDaApi()`. */
  readonly urlBase?: string;
  /**
   * Porta do login com Google (ADR-012). Padrão: o adaptador nativo, criado
   * uma vez na montagem. Os testes passam o fake
   * (`src/testes/login-google-falso.ts`).
   */
  readonly loginGoogle?: LoginGoogle;
  readonly children: ReactNode;
}

/** Guarda a rota atual num ref, sem fazer a raiz renderizar de novo. */
function RastreadorDeRota({
  destino,
}: {
  readonly destino: RefObject<string | undefined>;
}) {
  const rota = usePathname();
  useEffect(() => {
    destino.current = rota;
  }, [destino, rota]);
  return null;
}

/**
 * Provedores do app: `QueryClientProvider`, `LoginGoogleProvider`,
 * `SessaoProvider` e `ModoProvider`, com a rota atual (do Expo Router) ligada à sessão para o
 * retorno depois de um 401 (CA14). As dependências vêm por props: a raiz
 * passa as reais, os testes de rota passam os fakes. Fica fora de `src/app/`
 * porque todo arquivo de lá vira rota.
 *
 * O `ModoProvider` fica dentro da sessão só para as duas leituras do
 * secure-store correrem juntas; ele não depende dela, e sair da conta não
 * muda o modo (P3).
 */
export function Provedores({
  armazenamento,
  armazenamentoDoModo,
  queryClient,
  fetch,
  urlBase,
  loginGoogle,
  children,
}: PropsDosProvedores) {
  const rotaAtual = useRef<string | undefined>(undefined);
  const obterRotaAtual = useCallback(() => rotaAtual.current, []);
  // O adaptador nativo só é criado sem a porta nas props (os testes nunca o
  // criam).
  const [nativo] = useState(() =>
    loginGoogle === undefined ? criarLoginGoogleNativo() : null,
  );
  const google = loginGoogle ?? nativo ?? LOGIN_GOOGLE_INDISPONIVEL;
  return (
    <QueryClientProvider client={queryClient}>
      <LoginGoogleProvider loginGoogle={google}>
        <SessaoProvider
          armazenamento={armazenamento}
          queryClient={queryClient}
          obterRotaAtual={obterRotaAtual}
          {...(fetch !== undefined && { fetch })}
          {...(urlBase !== undefined && { urlBase })}
        >
          <RastreadorDeRota destino={rotaAtual} />
          <ModoProvider armazenamento={armazenamentoDoModo}>
            {children}
          </ModoProvider>
        </SessaoProvider>
      </LoginGoogleProvider>
    </QueryClientProvider>
  );
}
