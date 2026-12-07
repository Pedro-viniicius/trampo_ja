import type * as PacoteReal from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';
import {
  createContext,
  createElement,
  type ReactNode,
  useContext,
} from 'react';
import { TurboModuleRegistry } from 'react-native';
import { type ConfigDoGoogle, configDoGoogle } from '../api/config';

/**
 * Resultado de pedir a conta do Google (ADR-012).
 *
 * - `sucesso`: o ID token e o e-mail que o SDK devolveu. O ID token vale
 *   cerca de 1 h e abre a conta: quem o recebe o usa uma vez e o descarta
 *   (CA104: nada de secure-store, estado do React, rota, `testID`, log ou
 *   cache de mutação). O e-mail só vira a impressão da conta (D43).
 * - `cancelado`: a pessoa fechou a escolha de conta. Nada acontece (CA99).
 * - `sem_play_services`: Android sem Google Play Services.
 * - `falha`: qualquer outra falha do SDK (sem detalhe: o erro nativo pode
 *   trazer dado da conta).
 */
export type ResultadoDoGoogle =
  | {
      readonly tipo: 'sucesso';
      readonly idToken: string;
      readonly email: string;
    }
  | { readonly tipo: 'cancelado' }
  | { readonly tipo: 'sem_play_services' }
  | { readonly tipo: 'falha' };

/**
 * Porta do login com Google. Isola a biblioteca nativa: trocar de
 * biblioteca (ver "Riscos" do plano `login-google`) mexe só no adaptador.
 */
export interface LoginGoogle {
  /**
   * O login com Google funciona neste build e neste aparelho. Falso sem
   * configuração, no Expo Go ou sem o módulo nativo (CA106): o botão não
   * aparece.
   */
  disponivel(): boolean;
  /** Abre a escolha de conta. Nunca rejeita. */
  obterIdToken(): Promise<ResultadoDoGoogle>;
}

const FALHA: ResultadoDoGoogle = { tipo: 'falha' };
const CANCELADO: ResultadoDoGoogle = { tipo: 'cancelado' };
const SEM_PLAY_SERVICES: ResultadoDoGoogle = { tipo: 'sem_play_services' };

/** Login com Google desligado: o padrão fora do provedor (falha fechada). */
export const LOGIN_GOOGLE_INDISPONIVEL: LoginGoogle = Object.freeze({
  disponivel: () => false,
  obterIdToken: async () => FALHA,
});

/**
 * O que o adaptador usa do `@react-native-google-signin/google-signin`
 * (API "Original"). O pacote real é conferido contra este tipo no fim do
 * arquivo, em tempo de compilação.
 */
export interface PacoteDoGoogle {
  readonly GoogleSignin: {
    configure(opcoes: { webClientId: string; iosClientId?: string }): void;
    hasPlayServices(opcoes: {
      showPlayServicesUpdateDialog: boolean;
    }): Promise<boolean>;
    signIn(): Promise<
      | {
          readonly type: 'success';
          readonly data: {
            readonly idToken: string | null;
            readonly user: { readonly email: string };
          };
        }
      | { readonly type: 'cancelled'; readonly data: null }
    >;
    signOut(): Promise<unknown>;
  };
  readonly statusCodes: {
    readonly SIGN_IN_CANCELLED: string;
    readonly PLAY_SERVICES_NOT_AVAILABLE: string;
  };
}

/** Dependências do adaptador nativo; os testes passam as suas. */
export interface DependenciasDoLoginNativo {
  /** `configDoGoogle()`: `null` sem configuração. */
  readonly config: ConfigDoGoogle | null;
  /** `Constants.executionEnvironment`. */
  readonly ambiente: unknown;
  /** O módulo nativo `RNGoogleSignin` existe neste binário. Pode lançar. */
  readonly temModuloNativo: () => boolean;
  /** Carrega o pacote. Pode lançar (no Expo Go, o pacote lança no import). */
  readonly carregarPacote: () => PacoteDoGoogle;
}

/** Nome do TurboModule do pacote (`src/spec/NativeGoogleSignin.ts`). */
export const NOME_DO_MODULO_NATIVO = 'RNGoogleSignin';

/**
 * Ambientes em que o login nativo pode rodar: development build e build de
 * loja (`bare`; `standalone` nos builds do EAS). O Expo Go (`storeClient`) e
 * qualquer valor desconhecido ficam de fora (falha fechada).
 */
const AMBIENTES_NATIVOS: ReadonlySet<unknown> = new Set(['bare', 'standalone']);

function dependenciasReais(): DependenciasDoLoginNativo {
  return {
    config: configDoGoogle(),
    ambiente: Constants.executionEnvironment,
    temModuloNativo: () =>
      TurboModuleRegistry.get(NOME_DO_MODULO_NATIVO) != null,
    // `require` aqui dentro, e não `import` no topo: o pacote lê o módulo
    // nativo ao ser carregado e lança no Expo Go.
    carregarPacote: () =>
      require('@react-native-google-signin/google-signin') as PacoteDoGoogle,
  };
}

/** `code` de um erro do SDK, se houver (sem ler mais nada do erro). */
function codigoDoErro(erro: unknown): unknown {
  try {
    return typeof erro === 'object' && erro !== null && 'code' in erro
      ? (erro as { code: unknown }).code
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Adaptador sobre o `@react-native-google-signin/google-signin`.
 *
 * - `disponivel()`: há configuração (`configDoGoogle`), o ambiente não é o
 *   Expo Go, o módulo nativo existe e o pacote carrega. A resposta é
 *   calculada uma vez; qualquer exceção vira `false`.
 * - `obterIdToken()`: chama `configure` uma vez, depois `hasPlayServices`
 *   (com o diálogo de atualização do Play) e `signIn`. Logo depois do
 *   `signIn`, chama `signOut` sem esperar (CA109): a sessão do Google não
 *   fica no aparelho, a escolha de conta aparece sempre, e "Sair" do app não
 *   deixa o Google logado. Nunca rejeita e nunca repassa o erro do SDK.
 */
export function criarLoginGoogleNativo(
  dependencias: DependenciasDoLoginNativo = dependenciasReais(),
): LoginGoogle {
  const { config } = dependencias;
  /** `undefined`: ainda não tentou carregar; `null`: indisponível. */
  let pacote: PacoteDoGoogle | null | undefined;
  let configurado = false;

  function carregar(): PacoteDoGoogle | null {
    if (pacote !== undefined) {
      return pacote;
    }
    pacote = null;
    try {
      if (
        config !== null &&
        AMBIENTES_NATIVOS.has(dependencias.ambiente) &&
        dependencias.temModuloNativo()
      ) {
        const carregado = dependencias.carregarPacote();
        if (
          typeof carregado?.GoogleSignin?.signIn === 'function' &&
          typeof carregado.statusCodes === 'object'
        ) {
          pacote = carregado;
        }
      }
    } catch {
      // Sem log: o pacote não carrega neste ambiente (falha fechada).
      pacote = null;
    }
    return pacote;
  }

  function sairDoGoogle(sdk: PacoteDoGoogle): void {
    try {
      void sdk.GoogleSignin.signOut().catch(() => undefined);
    } catch {
      // Sem log; a próxima escolha de conta ainda funciona.
    }
  }

  function traduzirErro(sdk: PacoteDoGoogle, erro: unknown): ResultadoDoGoogle {
    const codigo = codigoDoErro(erro);
    try {
      if (codigo === sdk.statusCodes.SIGN_IN_CANCELLED) {
        return CANCELADO;
      }
      if (codigo === sdk.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return SEM_PLAY_SERVICES;
      }
    } catch {
      // Constantes nativas ilegíveis: falha.
    }
    return FALHA;
  }

  return {
    disponivel() {
      return carregar() !== null;
    },
    async obterIdToken() {
      const sdk = carregar();
      if (sdk === null || config === null) {
        return FALHA;
      }
      try {
        if (!configurado) {
          sdk.GoogleSignin.configure({
            webClientId: config.webClientId,
            ...(config.iosClientId !== undefined && {
              iosClientId: config.iosClientId,
            }),
          });
          configurado = true;
        }
        const comPlay = await sdk.GoogleSignin.hasPlayServices({
          showPlayServicesUpdateDialog: true,
        });
        if (!comPlay) {
          return SEM_PLAY_SERVICES;
        }
        const resposta = await sdk.GoogleSignin.signIn();
        if (resposta.type !== 'success') {
          return CANCELADO;
        }
        sairDoGoogle(sdk);
        const idToken = resposta.data?.idToken;
        const email = resposta.data?.user?.email;
        if (
          typeof idToken !== 'string' ||
          idToken === '' ||
          typeof email !== 'string' ||
          email.trim() === ''
        ) {
          return FALHA;
        }
        return { tipo: 'sucesso', idToken, email };
      } catch (erro) {
        return traduzirErro(sdk, erro);
      }
    },
  };
}

const ContextoDoLoginGoogle = createContext<LoginGoogle>(
  LOGIN_GOOGLE_INDISPONIVEL,
);

export interface PropsDoLoginGoogleProvider {
  readonly loginGoogle: LoginGoogle;
  readonly children: ReactNode;
}

/** Entrega a porta do login com Google aos hooks (`useLoginGoogle`). */
export function LoginGoogleProvider({
  loginGoogle,
  children,
}: PropsDoLoginGoogleProvider) {
  return createElement(
    ContextoDoLoginGoogle.Provider,
    { value: loginGoogle },
    children,
  );
}

/**
 * A porta do login com Google do provedor. Fora dele, o login fica
 * indisponível (`LOGIN_GOOGLE_INDISPONIVEL`), e o botão não aparece.
 */
export function useLoginGoogle(): LoginGoogle {
  return useContext(ContextoDoLoginGoogle);
}

// Confere em tempo de compilação que o pacote real cabe em `PacoteDoGoogle`
// (só tipos: nada do pacote é carregado aqui).
type ConfereOPacote<T extends PacoteDoGoogle> = T;
export type PacoteRealDoGoogle = ConfereOPacote<typeof PacoteReal>;
