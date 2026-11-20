import { type UseMutationResult, useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClienteHttp } from '../../api/cliente';
import {
  cadastrar,
  entrar,
  entrarComGoogle,
  excluirConta,
  exportarDados,
} from '../../api/contas';
import { ehErroDaApi, ehErroDeRede } from '../../api/erros';
import type {
  ConfirmacaoDeIdentidade,
  Credenciais,
  EntradaComGoogle,
  Sessao,
} from '../../api/tipos';
import { type ChaveDeErro, chaveDoErro } from '../erros';
import {
  compartilharExportacao,
  type ResultadoDoCompartilhamento,
} from '../exportacao';
import {
  type LoginGoogle,
  type ResultadoDoGoogle,
  useLoginGoogle,
} from '../login-google';
import { useCliente, useSessao } from '../sessao';

/**
 * Tempo, em ms, que a mutação fica no cache sem ninguém olhando. Zero tira as
 * credenciais (`variables`) da memória assim que a tela deixa de observar.
 */
const SEM_CACHE = 0;

/** Função da API que troca credenciais por um token de sessão. */
type FuncaoDeSessao = (
  cliente: ClienteHttp,
  credenciais: Credenciais,
) => Promise<Sessao>;

/**
 * Limpa `variables` (credenciais, senha) e `data` depois do sucesso. Não é no
 * `onSuccess` do hook porque `reset()` ali descartaria o `onSuccess` do
 * `mutate(...)` que a rota passar. Este efeito roda depois de todos os
 * callbacks.
 */
function useLimparDepoisDoSucesso({
  isSuccess,
  reset,
}: Pick<UseMutationResult<unknown, Error, never>, 'isSuccess' | 'reset'>) {
  useEffect(() => {
    if (isSuccess) {
      reset();
    }
  }, [isSuccess, reset]);
}

/**
 * Entrar e cadastrar rodam sem conexão (`networkMode: 'always'`) e falham na
 * hora com `ErroDeRede` (CA58): o padrão do TanStack pausaria a mutação com a
 * senha em `variables` e a enviaria sozinha quando a rede voltasse. Sem nova
 * tentativa (`retry: 0`): repetir o login gastaria o limite de tentativas.
 */
function useMutacaoDeSessao(
  chamar: FuncaoDeSessao,
): UseMutationResult<void, Error, Credenciais> {
  const cliente = useCliente();
  const sessao = useSessao();
  const mutacao = useMutation<void, Error, Credenciais>({
    networkMode: 'always',
    retry: 0,
    gcTime: SEM_CACHE,
    mutationFn: async (credenciais) => {
      const { token } = await chamar(cliente, credenciais);
      // O e-mail só vira a impressão da conta (D43), dentro da sessão. Sem
      // método gravado, a sessão vale `senha` (D80): o login com senha
      // grava o mesmo que antes do login com Google.
      await sessao.entrar(token, credenciais.email);
    },
  });
  useLimparDepoisDoSucesso(mutacao);
  return mutacao;
}

/**
 * Cria a conta (`POST /contas`) e, no sucesso, entrega o token e o e-mail à
 * sessão (CA1; o e-mail vira a impressão da conta, D43). O token não sai da mutação: `data` é sempre `undefined` (CA15). As
 * credenciais ficam só em `variables` até a mutação terminar; no sucesso o
 * hook faz `reset()`. Erros sobem como `ErroDaApi`/`ErroDeRede`.
 */
export function useCadastrar() {
  return useMutacaoDeSessao(cadastrar);
}

/** Como `useCadastrar`, com `POST /sessoes`. */
export function useEntrar() {
  return useMutacaoDeSessao(entrar);
}

/**
 * Saída local (token, impressão e cache apagados) sem esperar a rede, e
 * `DELETE /sessoes` em segundo plano (S6; ver `Sessao.sair`). A sessão nunca
 * rejeita, então a mutação também não. Roda mesmo sem conexão
 * (`networkMode: 'always'`): o padrão do TanStack pausaria a mutação e a
 * pessoa não conseguiria sair offline.
 */
export function useSair() {
  const sessao = useSessao();
  return useMutation<void, Error, void>({
    mutationFn: () => sessao.sair(),
    networkMode: 'always',
  });
}

/** Geração da sessão em que a exclusão começou (ver `Sessao.geracao`). */
export interface ContextoDaExclusao {
  readonly geracao: number;
}

/**
 * Como a exclusão e a exportação confirmam a identidade: a senha digitada
 * (texto) ou a confirmação que `useConfirmarComGoogle().usar()` entrega
 * (CA103).
 */
export type ConfirmacaoDaAcao = string | ConfirmacaoDeIdentidade;

function corpoDaAcao(confirmacao: ConfirmacaoDaAcao): ConfirmacaoDeIdentidade {
  return typeof confirmacao === 'string' ? { senha: confirmacao } : confirmacao;
}

/**
 * `POST /contas/eu/exclusao` com a senha (CA17, D25) ou, na sessão aberta
 * com Google, com o ID token novo (CA103, D80): `mutate(senha)` ou
 * `mutate(confirmacaoGoogle.usar())`. A senha ou o ID token vão em
 * `variables` e saem do cache de mutações com o `reset()` depois do sucesso
 * e com `gcTime: 0` quando a tela deixa de observar (CA24, CA104). Roda sem conexão (`networkMode: 'always'`, falha na hora com
 * `ErroDeRede`) e sem nova tentativa (`retry: 0`): repetir sozinho gastaria o
 * limite de 5 tentativas de senha.
 *
 * No sucesso, se a sessão ainda é a mesma em que o pedido começou, chama
 * `sessao.encerrarPorExclusao()`: token e cache apagados sem `DELETE
 * /sessoes`, e o login mostra `conta_excluida`. Erros sobem crus para a rota
 * traduzir com `chaveDoErro(erro, 'nenhum')`: 403 `senha_incorreta` ou
 * `google_nao_confere`, 429 (`muitas_tentativas_acao`), 503 `google_*`,
 * `ErroDeRede`; o 401 já expira a sessão pelo cliente HTTP.
 */
export function useExcluirConta(): UseMutationResult<
  void,
  Error,
  ConfirmacaoDaAcao,
  ContextoDaExclusao
> {
  const cliente = useCliente();
  const sessao = useSessao();
  const mutacao = useMutation<
    void,
    Error,
    ConfirmacaoDaAcao,
    ContextoDaExclusao
  >({
    mutationFn: (confirmacao) =>
      excluirConta(cliente, corpoDaAcao(confirmacao)),
    networkMode: 'always',
    retry: 0,
    gcTime: SEM_CACHE,
    onMutate: () => ({ geracao: sessao.geracao() }),
    onSuccess: async (_dados, _senha, contexto) => {
      // Outra sessão começou durante o pedido: não a derruba.
      if (contexto.geracao !== sessao.geracao()) {
        return;
      }
      await sessao.encerrarPorExclusao();
    },
  });
  useLimparDepoisDoSucesso(mutacao);
  return mutacao;
}

/** Resultado de `exportar(confirmacao)` em `useExportarDados`. */
export type ResultadoDaExportacao =
  | { readonly tipo: 'compartilhado' }
  | { readonly tipo: 'indisponivel' }
  | { readonly tipo: 'erro'; readonly erro: Error }
  | { readonly tipo: 'descartada' };

const DESCARTADA: ResultadoDaExportacao = { tipo: 'descartada' };

function comoErro(erro: unknown): Error {
  return erro instanceof Error ? erro : new Error('falha desconhecida');
}

/**
 * `POST /contas/eu/exportacao` com a senha (ou, na sessão aberta com Google,
 * com a confirmação de `useConfirmarComGoogle().usar()`, CA103) e entrega do
 * JSON pela folha de compartilhamento (CA19, D26). `exportar(confirmacao)`
 * nunca rejeita:
 *
 * - `compartilhado`: o arquivo foi gerado e a folha abriu e fechou (o
 *   cancelamento não é detectável).
 * - `indisponivel`: o aparelho não tem folha de compartilhamento, ou gravar o
 *   arquivo ou abrir a folha falhou (texto `compartilhamento_indisponivel`).
 * - `erro`: o pedido falhou; o erro vem cru (403 `senha_incorreta` ou
 *   `google_nao_confere`, 429, `ErroDeRede`, 5xx) para a rota traduzir com
 *   `chaveDoErro(erro, 'nenhum')`.
 * - `descartada`: a sessão mudou durante o pedido (saída, expiração), e nada
 *   é compartilhado; ou já havia uma exportação em andamento (toque duplo).
 *
 * O JSON nunca entra no TanStack: a mutação só devolve o resultado acima, e
 * `exportar` faz `reset()` no fim (sucesso ou erro), o que tira a senha ou
 * o ID token (`variables`), o resultado e o erro do cache de mutações (CA24,
 * CA104).
 * `exportando` vale `true` do pedido até a folha fechar.
 */
export function useExportarDados() {
  const cliente = useCliente();
  const { geracao } = useSessao();
  const emVoo = useRef(false);
  const geracaoDoPedido = useRef(0);
  const { mutateAsync, isPending, reset } = useMutation<
    ResultadoDoCompartilhamento | 'descartada',
    Error,
    ConfirmacaoDaAcao
  >({
    mutationFn: async (confirmacao) => {
      const dados = await exportarDados(cliente, corpoDaAcao(confirmacao));
      if (geracaoDoPedido.current !== geracao()) {
        return 'descartada';
      }
      try {
        return await compartilharExportacao(dados);
      } catch {
        // O erro da biblioteca fica aqui, sem log (CA24).
        return 'indisponivel';
      }
    },
    networkMode: 'always',
    retry: 0,
    gcTime: SEM_CACHE,
  });

  const exportar = useCallback(
    async (confirmacao: ConfirmacaoDaAcao): Promise<ResultadoDaExportacao> => {
      if (emVoo.current) {
        return DESCARTADA;
      }
      emVoo.current = true;
      const geracaoAntes = geracao();
      geracaoDoPedido.current = geracaoAntes;
      try {
        const tipo = await mutateAsync(confirmacao);
        return tipo === 'descartada' || geracaoAntes !== geracao()
          ? DESCARTADA
          : { tipo };
      } catch (erro) {
        return geracaoAntes === geracao()
          ? { tipo: 'erro', erro: comoErro(erro) }
          : DESCARTADA;
      } finally {
        emVoo.current = false;
        reset();
      }
    },
    [geracao, mutateAsync, reset],
  );

  return { exportar, exportando: isPending };
}

/**
 * `obterIdToken` da porta, que não deveria rejeitar; se rejeitar (uma porta
 * mal feita), vira `falha` e a etapa não fica presa.
 */
async function obterSemRejeitar(
  loginGoogle: LoginGoogle,
): Promise<ResultadoDoGoogle> {
  try {
    return await loginGoogle.obterIdToken();
  } catch {
    return { tipo: 'falha' };
  }
}

/** Chave do erro de um resultado do SDK do Google que não é sucesso. */
function chaveDoResultadoDoGoogle(
  resultado: Exclude<ResultadoDoGoogle, { tipo: 'sucesso' | 'cancelado' }>,
): ChaveDeErro {
  return resultado.tipo === 'sem_play_services'
    ? 'sem_play_services'
    : 'google_indisponivel';
}

/**
 * Etapas de `useEntrarComGoogle`:
 *
 * - `ocioso`: nada em andamento (estado inicial, depois de cancelar, de um
 *   erro ou da entrada).
 * - `google`: a escolha de conta do Google está aberta.
 * - `enviando`: `POST /sessoes/google` com o ID token.
 * - `confirmar`: primeira entrada (409 `aceite_obrigatorio`, CA100); a tela
 *   mostra a confirmação de criação com o texto do aceite.
 * - `criando`: `POST /sessoes/google` com `aceiteDosTermos: true`.
 */
export type EtapaDoEntrarComGoogle =
  | 'ocioso'
  | 'google'
  | 'enviando'
  | 'confirmar'
  | 'criando';

/**
 * Resultado de `iniciar()` e `confirmarCriacao()`. Nunca traz o ID token.
 *
 * - `entrou`: a sessão abriu. O `email` é o da conta do Google, para o
 *   retorno da sessão expirada (`rotaParaAConta`, CA50).
 * - `confirmar`: primeira entrada; mostrar a confirmação de criação.
 * - `cancelado`: a pessoa fechou a escolha de conta ou cancelou a
 *   confirmação. Sem mensagem (CA99).
 * - `erro`: chave de `textos.erros` (também em `erro` do hook).
 * - `descartado`: já havia um pedido em andamento (toque duplo), ou não
 *   havia confirmação pendente.
 */
export type ResultadoDoEntrarComGoogle =
  | { readonly tipo: 'entrou'; readonly email: string }
  | { readonly tipo: 'confirmar' }
  | { readonly tipo: 'cancelado' }
  | { readonly tipo: 'erro'; readonly chave: ChaveDeErro }
  | { readonly tipo: 'descartado' };

export interface EntrarComGoogle {
  /** O botão do Google aparece (CA106). */
  readonly disponivel: boolean;
  readonly etapa: EtapaDoEntrarComGoogle;
  /**
   * E-mail da conta escolhida, nas etapas `confirmar` e `criando`, para o
   * texto da confirmação. Fora delas, `undefined`.
   */
  readonly email: string | undefined;
  /** Erro da última tentativa; some ao iniciar, confirmar ou cancelar. */
  readonly erro: ChaveDeErro | undefined;
  /** Abre a escolha de conta e envia o ID token à API. Nunca rejeita. */
  iniciar(): Promise<ResultadoDoEntrarComGoogle>;
  /** Na etapa `confirmar`, cria a conta (CA100). Nunca rejeita. */
  confirmarCriacao(): Promise<ResultadoDoEntrarComGoogle>;
  /** Na etapa `confirmar`, desiste: nada é criado e o ID token é esquecido. */
  cancelar(): void;
  /** Apaga o erro mostrado (ex.: a pessoa passou a usar o e-mail). */
  limparErro(): void;
}

const DESCARTADO: ResultadoDoEntrarComGoogle = { tipo: 'descartado' };
const CANCELADO_PELA_PESSOA: ResultadoDoEntrarComGoogle = { tipo: 'cancelado' };

/**
 * Erro que a pessoa pode tentar de novo com o mesmo ID token, na
 * confirmação: sem conexão, limite (429) ou o servidor/Google fora do ar
 * (5xx). Os demais (401, 403, 409) pedem outra escolha de conta.
 */
function ehErroPassageiro(erro: unknown): boolean {
  return (
    ehErroDeRede(erro) ||
    (ehErroDaApi(erro) && (erro.status === 429 || erro.status >= 500))
  );
}

/**
 * Entrar e criar conta com Google (CA99, CA100, ADR-012).
 *
 * `iniciar()` pede a conta ao Google (`google`) e manda o ID token à API
 * (`enviando`). Conta existente: abre a sessão com o e-mail do Google (a
 * impressão, D43) e o método `google` (D80). Primeira entrada (409
 * `aceite_obrigatorio`): vai para `confirmar`, e `confirmarCriacao()` reenvia
 * o mesmo ID token com `aceiteDosTermos: true` (`criando`).
 *
 * O ID token (CA104) fica só num `useRef`, entre o 409 e a confirmação. É
 * esquecido ao cancelar, na entrada, num erro que não é passageiro e ao
 * desmontar; nunca vai para estado do React, resultado, rota, log ou
 * secure-store. Na mutação, vai em `variables` só durante o pedido:
 * `reset()` no fim e `gcTime: 0`. Como em `useEntrar`, roda sem conexão
 * (`networkMode: 'always'`, falha na hora) e sem nova tentativa
 * (`retry: 0`).
 *
 * Erros viram chaves de `textos.erros` (`chaveDoErro(erro, 'google')`): 401
 * `token_google_invalido`, 403 `email_nao_verificado`, 409 `email_em_uso` ->
 * `email_com_senha` (D78), 429 `muitas_tentativas`, 503 `google_*`,
 * `sem_conexao`; do SDK, `sem_play_services` e `google_indisponivel`.
 */
export function useEntrarComGoogle(): EntrarComGoogle {
  const cliente = useCliente();
  const sessao = useSessao();
  const loginGoogle = useLoginGoogle();
  const [etapa, setEtapa] = useState<EtapaDoEntrarComGoogle>('ocioso');
  const [email, setEmail] = useState<string | undefined>(undefined);
  const [erro, setErro] = useState<ChaveDeErro | undefined>(undefined);
  const idToken = useRef<string | null>(null);
  const emailDoGoogle = useRef<string | null>(null);
  const etapaAtual = useRef<EtapaDoEntrarComGoogle>('ocioso');
  const montado = useRef(true);

  const { mutateAsync, reset } = useMutation<void, Error, EntradaComGoogle>({
    networkMode: 'always',
    retry: 0,
    gcTime: SEM_CACHE,
    mutationFn: async (entrada) => {
      const { token } = await entrarComGoogle(cliente, entrada);
      await sessao.entrar(token, emailDoGoogle.current ?? undefined, 'google');
    },
  });

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      idToken.current = null;
      emailDoGoogle.current = null;
    };
  }, []);

  const irPara = useCallback(
    (
      nova: EtapaDoEntrarComGoogle,
      extras: { email?: string; erro?: ChaveDeErro } = {},
    ) => {
      etapaAtual.current = nova;
      if (!montado.current) {
        return;
      }
      setEtapa(nova);
      setEmail(extras.email);
      setErro(extras.erro);
    },
    [],
  );

  const esquecer = useCallback(() => {
    idToken.current = null;
    emailDoGoogle.current = null;
  }, []);

  /** Manda o ID token guardado à API e decide a próxima etapa. */
  const enviar = useCallback(
    async (aceiteDosTermos: boolean): Promise<ResultadoDoEntrarComGoogle> => {
      const token = idToken.current;
      const conta = emailDoGoogle.current;
      if (token === null || conta === null) {
        esquecer();
        irPara('ocioso');
        return DESCARTADO;
      }
      irPara(aceiteDosTermos ? 'criando' : 'enviando', {
        ...(aceiteDosTermos && { email: conta }),
      });
      try {
        await mutateAsync(
          aceiteDosTermos
            ? { idToken: token, aceiteDosTermos }
            : { idToken: token },
        );
        esquecer();
        irPara('ocioso');
        return { tipo: 'entrou', email: conta };
      } catch (falha) {
        if (
          !aceiteDosTermos &&
          ehErroDaApi(falha) &&
          falha.status === 409 &&
          falha.codigo === 'aceite_obrigatorio'
        ) {
          // Primeira entrada (CA100): o ID token espera a confirmação.
          irPara('confirmar', { email: conta });
          return { tipo: 'confirmar' };
        }
        const chave = chaveDoErro(falha, 'google').geral ?? 'erro_servidor';
        if (aceiteDosTermos && ehErroPassageiro(falha)) {
          // A pessoa pode tocar em "Criar conta" de novo.
          irPara('confirmar', { email: conta, erro: chave });
        } else {
          esquecer();
          irPara('ocioso', { erro: chave });
        }
        return { tipo: 'erro', chave };
      } finally {
        // Tira o ID token de `variables` (CA104).
        reset();
      }
    },
    [esquecer, irPara, mutateAsync, reset],
  );

  const iniciar = useCallback(async (): Promise<ResultadoDoEntrarComGoogle> => {
    if (etapaAtual.current !== 'ocioso') {
      return DESCARTADO;
    }
    esquecer();
    irPara('google');
    const resultado = await obterSemRejeitar(loginGoogle);
    if (resultado.tipo === 'cancelado') {
      irPara('ocioso');
      return CANCELADO_PELA_PESSOA;
    }
    if (resultado.tipo !== 'sucesso') {
      const chave = chaveDoResultadoDoGoogle(resultado);
      irPara('ocioso', { erro: chave });
      return { tipo: 'erro', chave };
    }
    if (!montado.current) {
      // A tela saiu durante a escolha: o ID token não é usado.
      etapaAtual.current = 'ocioso';
      return DESCARTADO;
    }
    idToken.current = resultado.idToken;
    emailDoGoogle.current = resultado.email;
    return enviar(false);
  }, [enviar, esquecer, irPara, loginGoogle]);

  const confirmarCriacao =
    useCallback(async (): Promise<ResultadoDoEntrarComGoogle> => {
      if (etapaAtual.current !== 'confirmar') {
        return DESCARTADO;
      }
      return enviar(true);
    }, [enviar]);

  const cancelar = useCallback(() => {
    if (etapaAtual.current !== 'confirmar') {
      return;
    }
    esquecer();
    irPara('ocioso');
  }, [esquecer, irPara]);

  const limparErro = useCallback(() => {
    if (montado.current) {
      setErro(undefined);
    }
  }, []);

  return {
    disponivel: loginGoogle.disponivel(),
    etapa,
    email: etapa === 'confirmar' || etapa === 'criando' ? email : undefined,
    erro,
    iniciar,
    confirmarCriacao,
    cancelar,
    limparErro,
  };
}

/** Situação de `useConfirmarComGoogle` (prop `google.situacao` da spec). */
export type SituacaoDaConfirmacaoGoogle =
  | 'pendente'
  | 'confirmando'
  | 'confirmado';

export interface ConfirmarComGoogle {
  /**
   * A confirmação com Google funciona neste aparelho. Falso na sessão Google
   * aberta no Expo Go ou sem configuração (CA106): a tela mostra que a
   * confirmação está indisponível.
   */
  readonly disponivel: boolean;
  readonly situacao: SituacaoDaConfirmacaoGoogle;
  /** E-mail da conta escolhida, em `confirmado`. */
  readonly email: string | undefined;
  /** Erro da última escolha de conta; some ao confirmar de novo. */
  readonly erro: ChaveDeErro | undefined;
  /** Abre a escolha de conta. Nunca rejeita. */
  confirmar(): Promise<void>;
  /**
   * Entrega `{ idTokenGoogle }` para `useExcluirConta` ou
   * `useExportarDados` e esquece o ID token: ele vale para um pedido só, e a
   * situação volta a `pendente`. Sem confirmação, `null`.
   */
  usar(): ConfirmacaoDeIdentidade | null;
}

/**
 * Confirmação de identidade com Google para excluir a conta e exportar os
 * dados, na sessão aberta com Google (CA103, D80; `sessao.metodo()`).
 *
 * `confirmar()` abre a escolha de conta (`confirmando`) e, no sucesso, guarda
 * o ID token num `useRef` (`confirmado`, com o e-mail para a tela). A API
 * confere o `sub` e a idade do token (até 10 min) e responde 403
 * `google_nao_confere` se não bater. O ID token nunca vai para estado do
 * React (CA104); é esquecido no `usar()`, ao confirmar de novo e ao
 * desmontar. Cancelar a escolha volta a `pendente` sem erro.
 */
export function useConfirmarComGoogle(): ConfirmarComGoogle {
  const loginGoogle = useLoginGoogle();
  const [situacao, setSituacao] =
    useState<SituacaoDaConfirmacaoGoogle>('pendente');
  const [email, setEmail] = useState<string | undefined>(undefined);
  const [erro, setErro] = useState<ChaveDeErro | undefined>(undefined);
  const idToken = useRef<string | null>(null);
  const emVoo = useRef(false);
  const montado = useRef(true);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      idToken.current = null;
    };
  }, []);

  const mostrar = useCallback(
    (
      nova: SituacaoDaConfirmacaoGoogle,
      extras: { email?: string; erro?: ChaveDeErro } = {},
    ) => {
      if (!montado.current) {
        return;
      }
      setSituacao(nova);
      setEmail(extras.email);
      setErro(extras.erro);
    },
    [],
  );

  const confirmar = useCallback(async () => {
    if (emVoo.current) {
      return;
    }
    emVoo.current = true;
    idToken.current = null;
    mostrar('confirmando');
    try {
      const resultado = await obterSemRejeitar(loginGoogle);
      if (resultado.tipo === 'sucesso') {
        if (montado.current) {
          idToken.current = resultado.idToken;
        }
        mostrar('confirmado', { email: resultado.email });
      } else if (resultado.tipo === 'cancelado') {
        mostrar('pendente');
      } else {
        mostrar('pendente', { erro: chaveDoResultadoDoGoogle(resultado) });
      }
    } finally {
      emVoo.current = false;
    }
  }, [loginGoogle, mostrar]);

  const usar = useCallback((): ConfirmacaoDeIdentidade | null => {
    const token = idToken.current;
    idToken.current = null;
    if (token === null) {
      return null;
    }
    mostrar('pendente');
    return { idTokenGoogle: token };
  }, [mostrar]);

  return {
    disponivel: loginGoogle.disponivel(),
    situacao,
    email: situacao === 'confirmado' ? email : undefined,
    erro,
    confirmar,
    usar,
  };
}
