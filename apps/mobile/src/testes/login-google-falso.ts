import type { LoginGoogle, ResultadoDoGoogle } from '../estado/login-google';

/** ID token fictício que o fake devolve por padrão (não é um JWT). */
export const ID_TOKEN_DE_TESTE = 'id-token-google-de-teste';
/** E-mail fictício da conta do Google do fake. */
export const EMAIL_DO_GOOGLE_DE_TESTE = 'pessoa.google@exemplo.com';

/** Sucesso com o ID token e o e-mail de teste (ou os dados). */
export function sucessoDoGoogle(
  idToken: string = ID_TOKEN_DE_TESTE,
  email: string = EMAIL_DO_GOOGLE_DE_TESTE,
): ResultadoDoGoogle {
  return { tipo: 'sucesso', idToken, email };
}

/** Escolha de conta que o teste resolve na hora que quiser. */
export interface EscolhaPendente {
  resolver(resultado: ResultadoDoGoogle): void;
}

export interface LoginGoogleFalso extends LoginGoogle {
  /** Enfileira o resultado da próxima `obterIdToken`. */
  responder(resultado: ResultadoDoGoogle): void;
  /**
   * A próxima `obterIdToken` fica pendente até o teste chamar `resolver`
   * (para olhar o estado "Aguardando o Google…").
   */
  adiar(): EscolhaPendente;
  /** Liga ou desliga `disponivel()`. */
  definirDisponivel(disponivel: boolean): void;
  /** Quantas vezes `obterIdToken` foi chamada. */
  readonly chamadas: () => number;
}

export interface OpcoesDoLoginGoogleFalso {
  /** Padrão: `true`. */
  readonly disponivel?: boolean;
  /** Resultado quando a fila está vazia. Padrão: `sucessoDoGoogle()`. */
  readonly padrao?: ResultadoDoGoogle;
}

/**
 * Fake da porta `LoginGoogle` (CA105): nenhum teste chama o SDK nativo, que
 * o `setup-jest` faz lançar. Sem nada enfileirado, devolve `padrao`;
 * indisponível, devolve `falha` sem consumir a fila.
 *
 * ```ts
 * const google = criarLoginGoogleFalso();
 * google.responder({ tipo: 'cancelado' });
 * await renderizar(<Tela />, { loginGoogle: google });
 * ```
 */
export function criarLoginGoogleFalso({
  disponivel = true,
  padrao = sucessoDoGoogle(),
}: OpcoesDoLoginGoogleFalso = {}): LoginGoogleFalso {
  let ligado = disponivel;
  let chamadas = 0;
  const fila: Array<ResultadoDoGoogle | Promise<ResultadoDoGoogle>> = [];
  return {
    disponivel: () => ligado,
    async obterIdToken() {
      chamadas += 1;
      // Como o adaptador real: indisponível, falha sem abrir nada.
      if (!ligado) {
        return { tipo: 'falha' };
      }
      return fila.shift() ?? padrao;
    },
    responder(resultado) {
      fila.push(resultado);
    },
    adiar() {
      let resolver: (resultado: ResultadoDoGoogle) => void = () => undefined;
      fila.push(
        new Promise<ResultadoDoGoogle>((resolve) => {
          resolver = resolve;
        }),
      );
      return { resolver: (resultado) => resolver(resultado) };
    },
    definirDisponivel(novo) {
      ligado = novo;
    },
    chamadas: () => chamadas,
  };
}

/** Fake com o Google desligado (como sem configuração ou no Expo Go). */
export function criarLoginGoogleIndisponivel(): LoginGoogleFalso {
  return criarLoginGoogleFalso({ disponivel: false });
}
