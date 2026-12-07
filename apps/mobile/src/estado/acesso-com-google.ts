import { useIsFocused } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import type { EtapaDoGoogle } from '../telas/tipos';
import type { ChaveDeErro } from '../textos/pt-BR';
import { useEntrarComGoogle } from './consultas/conta';

/** Quem entrou com Google, para o contêiner decidir para onde ir. */
export interface EntradaComGoogleConcluida {
  /** E-mail da conta do Google: o retorno da sessão expirada (CA50). */
  readonly email: string;
  /** A conta nasceu agora (CA100): vai completar o perfil, como o Cadastro. */
  readonly contaNova: boolean;
}

/** Confirmação de criação da primeira entrada (CA100). */
export interface ConfirmacaoDeCriacaoComGoogle {
  readonly email: string | undefined;
  readonly criando: boolean;
  readonly erro: ChaveDeErro | undefined;
  readonly criarConta: () => void;
  readonly cancelar: () => void;
}

export interface AcessoComGoogle {
  /** Props do botão nas telas Entrada, Entrar e Cadastro. */
  readonly botao: {
    readonly googleDisponivel: boolean;
    readonly onContinuarComGoogle: () => void;
    readonly etapaDoGoogle: EtapaDoGoogle;
    /**
     * A tela de origem voltou depois de a pessoa cancelar a confirmação
     * (botão Cancelar, voltar do cabeçalho ou do sistema): o foco de
     * acessibilidade vai ao "Continuar com Google" (D1). Na primeira
     * montagem, `false`.
     */
    readonly focarGoogleAoMontar: boolean;
  };
  /** Erro do Google para o aviso geral da tela (fora da confirmação). */
  readonly erro: ChaveDeErro | undefined;
  /**
   * Na primeira entrada, os dados da tela "Falta pouco!"
   * (`ConcluirCadastroComGoogle`); fora dela, `null`.
   */
  readonly confirmacao: ConfirmacaoDeCriacaoComGoogle | null;
  /** Apaga o erro do Google (a pessoa passou a usar o e-mail). */
  readonly limparErro: () => void;
}

/**
 * Liga `useEntrarComGoogle` às telas públicas (CA99, CA100, CA106). A
 * confirmação de criação é desenhada pelo próprio contêiner, no lugar da
 * tela, e não numa rota: o ID token fica no `useRef` do hook e nunca vira
 * parâmetro de rota (CA104).
 *
 * `aoEntrar` recebe o e-mail do Google e se a conta é nova; o contêiner
 * navega (retorno da sessão expirada, completar perfil ou o guarda da raiz).
 *
 * Com a confirmação na tela, voltar (Cancelar, cabeçalho, botão do sistema,
 * gesto do iOS) cancela e devolve a tela de origem, com o foco no botão do
 * Google (`focarGoogleAoMontar`).
 */
export function useAcessoComGoogle(
  aoEntrar: (entrada: EntradaComGoogleConcluida) => void,
): AcessoComGoogle {
  const google = useEntrarComGoogle();
  const { iniciar, confirmarCriacao, cancelar, limparErro, etapa, erro } =
    google;
  const aoEntrarAtual = useRef(aoEntrar);
  useEffect(() => {
    aoEntrarAtual.current = aoEntrar;
  }, [aoEntrar]);

  // Some ao começar outra entrada: o foco só volta ao botão depois de um
  // cancelamento, não depois de um erro.
  const [voltouDaConfirmacao, setVoltouDaConfirmacao] = useState(false);

  const continuar = useCallback(() => {
    setVoltouDaConfirmacao(false);
    void iniciar().then((resultado) => {
      if (resultado.tipo === 'entrou') {
        aoEntrarAtual.current({ email: resultado.email, contaNova: false });
      }
    });
  }, [iniciar]);

  const criarConta = useCallback(() => {
    void confirmarCriacao().then((resultado) => {
      if (resultado.tipo === 'entrou') {
        aoEntrarAtual.current({ email: resultado.email, contaNova: true });
      }
    });
  }, [confirmarCriacao]);

  const naConfirmacao = etapa === 'confirmar' || etapa === 'criando';

  const cancelarConfirmacao = useCallback(() => {
    if (etapa !== 'confirmar') {
      return;
    }
    cancelar();
    setVoltouDaConfirmacao(true);
  }, [cancelar, etapa]);

  // Voltar do sistema (Android) na "Falta pouco!" (R2/D2/Q1): cancela e
  // volta à tela de origem, sem fechar o app nem sair de Entrar ou Cadastro.
  // Durante `criando`, o toque é ignorado (a conta está nascendo). O
  // `BackHandler` chama primeiro o último registrado, que vem depois do
  // da navegação. Só com a rota focada: com os Termos abertos por cima, o
  // voltar fecha os Termos.
  const focada = useIsFocused();
  useEffect(() => {
    if (!naConfirmacao || !focada) {
      return;
    }
    const inscricao = BackHandler.addEventListener('hardwareBackPress', () => {
      cancelarConfirmacao();
      return true;
    });
    return () => inscricao.remove();
  }, [cancelarConfirmacao, focada, naConfirmacao]);

  // Gesto de voltar do iOS e `router.back()` nas rotas empilhadas: a saída
  // da rota vira o cancelamento. Só em `confirmar`: em `criando`, o guarda
  // da raiz tira as rotas públicas quando a sessão abre, e isso não pode
  // ser segurado.
  usePreventRemove(etapa === 'confirmar', () => {
    cancelarConfirmacao();
  });

  return {
    botao: {
      googleDisponivel: google.disponivel,
      onContinuarComGoogle: continuar,
      focarGoogleAoMontar: voltouDaConfirmacao,
      etapaDoGoogle:
        etapa === 'google'
          ? 'aguardando'
          : etapa === 'enviando'
            ? 'entrando'
            : 'ocioso',
    },
    erro: naConfirmacao ? undefined : erro,
    confirmacao: naConfirmacao
      ? {
          email: google.email,
          criando: etapa === 'criando',
          erro,
          criarConta,
          cancelar: cancelarConfirmacao,
        }
      : null,
    limparErro,
  };
}
