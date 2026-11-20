import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useConexao } from '../../../estado/conexao';
import {
  useConfirmarComGoogle,
  useExcluirConta,
} from '../../../estado/consultas/conta';
import { chaveDoErro } from '../../../estado/erros';
import { useSessao } from '../../../estado/sessao';
import { ExcluirConta } from '../../../telas';
import { textos } from '../../../textos/pt-BR';

/** Erro da exclusão já traduzido, com o lugar onde a tela o mostra. */
interface ErroDaExclusao {
  readonly texto: string;
  /**
   * `senha`: no campo de senha (`erroDaSenha`); `google`: abaixo do botão
   * "Confirmar com Google" (`erroDoGoogle`); `geral`: aviso geral.
   */
  readonly lugar: 'senha' | 'google' | 'geral';
}

/**
 * Traduz o erro da exclusão (`chaveDoErro(erro, 'nenhum')`). Senha incorreta
 * vai ao campo e a conta do Google que não confere vai ao bloco do Google
 * (CA103); o resto é aviso geral. Sem conexão e erro do servidor ganham a
 * versão que diz que a conta não foi excluída; 429 é o limite de ações.
 */
function erroDaExclusao(erro: unknown): ErroDaExclusao {
  const chave = chaveDoErro(erro, 'nenhum').geral ?? 'erro_servidor';
  switch (chave) {
    case 'senha_incorreta':
      return { texto: textos.erros.senha_incorreta, lugar: 'senha' };
    case 'google_nao_confere':
      return { texto: textos.erros.google_nao_confere, lugar: 'google' };
    case 'sem_conexao':
      return { texto: textos.excluirConta.semConexaoMotivo, lugar: 'geral' };
    case 'erro_servidor':
      return { texto: textos.excluirConta.erroServidor, lugar: 'geral' };
    default:
      return { texto: textos.erros[chave], lugar: 'geral' };
  }
}

/**
 * Excluir a conta (CA17, D25). A senha fica só no estado desta tela (nada na
 * URL, `testID` ou `console`, CA24). A tela pede a confirmação no diálogo e
 * só então chama `onExcluir`.
 *
 * No sucesso, o `useExcluirConta` encerra a sessão sem `DELETE /sessoes`, e a
 * raiz leva ao login com "Sua conta foi excluída.". No erro, o texto é
 * guardado antes do `reset()`, que tira a senha de `variables` no cache de
 * mutações. O `useExcluirConta` não trava toque duplo: a trava é o `useRef`.
 *
 * Sessão aberta com Google (D80, `sessao.metodo()`): no lugar da senha, o
 * "Confirmar com Google" (`useConfirmarComGoogle`) pega um ID token novo, que
 * vale para um pedido só e fica fora do estado da tela (CA104). Sem o Google
 * neste aparelho, a tela mostra que a confirmação está indisponível (CA106).
 */
export default function RotaDeExcluirConta() {
  const router = useRouter();
  const { online } = useConexao();
  const { metodo } = useSessao();
  const comGoogle = metodo() === 'google';
  const google = useConfirmarComGoogle();
  const exclusao = useExcluirConta();
  const { mutateAsync, reset } = exclusao;
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<ErroDaExclusao | undefined>(undefined);
  // E-mail da conta do Google confirmada, enquanto o pedido que a usou corre.
  const [emailEmUso, setEmailEmUso] = useState<string | undefined>(undefined);
  const emVoo = useRef(false);

  const aoMudarSenha = (texto: string) => {
    setSenha(texto);
    setErro(undefined);
  };

  const aoExcluir = async () => {
    if (emVoo.current || !online) {
      return;
    }
    let confirmacao: Parameters<typeof mutateAsync>[0];
    if (comGoogle) {
      const email = google.email;
      const doGoogle = google.usar();
      if (doGoogle === null) {
        return;
      }
      confirmacao = doGoogle;
      setEmailEmUso(email);
    } else {
      if (senha.length === 0) {
        return;
      }
      confirmacao = senha;
    }
    emVoo.current = true;
    setErro(undefined);
    try {
      await mutateAsync(confirmacao);
    } catch (falha) {
      setErro(erroDaExclusao(falha));
      reset();
    } finally {
      emVoo.current = false;
      setEmailEmUso(undefined);
    }
  };

  const erroDoGoogle =
    erro?.lugar === 'google'
      ? erro.texto
      : google.erro === undefined
        ? undefined
        : textos.erros[google.erro];

  const voltar = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/perfil/conta');
    }
  };

  return (
    <ExcluirConta
      metodo={comGoogle ? 'google' : 'senha'}
      googleDisponivel={google.disponivel}
      confirmacaoGoogle={
        // Durante o pedido, a confirmação usada continua na tela.
        emailEmUso !== undefined || exclusao.isPending
          ? 'confirmado'
          : situacaoNaTela(google.situacao)
      }
      emailDoGoogle={emailEmUso ?? google.email ?? null}
      erroDoGoogle={erroDoGoogle}
      onConfirmarComGoogle={() => {
        setErro(undefined);
        void google.confirmar();
      }}
      senha={senha}
      onMudarSenha={aoMudarSenha}
      excluindo={exclusao.isPending}
      semConexao={!online}
      {...(erro?.lugar === 'senha' && { erroDaSenha: erro.texto })}
      {...(erro?.lugar === 'geral' && { erro: erro.texto })}
      onExcluir={() => {
        void aoExcluir();
      }}
      onExportar={() => router.push('/perfil/exportar')}
      onCancelar={voltar}
    />
  );
}

/** Situação do hook com o nome que a tela usa (`confirmando` -> `aguardando`). */
function situacaoNaTela(
  situacao: 'pendente' | 'confirmando' | 'confirmado',
): 'pendente' | 'aguardando' | 'confirmado' {
  return situacao === 'confirmando' ? 'aguardando' : situacao;
}
