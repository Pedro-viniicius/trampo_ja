import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useConexao } from '../../../estado/conexao';
import {
  type ConfirmacaoDaAcao,
  useConfirmarComGoogle,
  useExportarDados,
} from '../../../estado/consultas/conta';
import { chaveDoErro } from '../../../estado/erros';
import { useSessao } from '../../../estado/sessao';
import { ExportarDados } from '../../../telas';
import { type ChaveDeErro, textos } from '../../../textos/pt-BR';

/** Erro da exportação já traduzido, com o lugar onde a tela o mostra. */
interface ErroDaExportacao {
  readonly texto: string;
  /**
   * `senha`: no campo de senha (`erroDaSenha`); `google`: abaixo do botão
   * "Confirmar com Google" (`erroDoGoogle`); `geral`: aviso geral.
   */
  readonly lugar: 'senha' | 'google' | 'geral';
}

/**
 * Senha incorreta vai ao campo e a conta do Google que não confere, ao bloco
 * do Google (CA103); o resto é aviso geral.
 */
function erroDaExportacao(chave: ChaveDeErro): ErroDaExportacao {
  return {
    texto: textos.erros[chave],
    lugar:
      chave === 'senha_incorreta'
        ? 'senha'
        : chave === 'google_nao_confere'
          ? 'google'
          : 'geral',
  };
}

/** Situação do hook com o nome que a tela usa (`confirmando` -> `aguardando`). */
function situacaoNaTela(
  situacao: 'pendente' | 'confirmando' | 'confirmado',
): 'pendente' | 'aguardando' | 'confirmado' {
  return situacao === 'confirmando' ? 'aguardando' : situacao;
}

/**
 * Exportar os dados (CA19, D26). `exportar(senha)` pede o JSON e o entrega
 * pela folha de compartilhamento (`compartilharExportacao`); o JSON nunca
 * passa por esta tela. A senha fica só no estado local (CA24).
 *
 * `descartada` (a sessão mudou no meio, ou toque duplo) não muda nada: a raiz
 * já está levando ao login, ou a primeira exportação segue. Depois de
 * compartilhar, a senha sai do estado: gerar de novo pede a senha outra vez.
 *
 * Sessão aberta com Google (D80, `sessao.metodo()`): no lugar da senha, o
 * "Confirmar com Google" (`useConfirmarComGoogle`) pega um ID token novo, que
 * vale para um pedido só e fica fora do estado da tela (CA104). Gerar de novo
 * pede outra confirmação. Sem o Google neste aparelho, a tela mostra que a
 * confirmação está indisponível (CA106).
 */
export default function RotaDeExportarDados() {
  const router = useRouter();
  const { online } = useConexao();
  const { metodo } = useSessao();
  const comGoogle = metodo() === 'google';
  const google = useConfirmarComGoogle();
  const { exportar, exportando } = useExportarDados();
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<ErroDaExportacao | undefined>(undefined);
  const [gerado, setGerado] = useState(false);
  // E-mail da conta do Google confirmada, enquanto o pedido que a usou corre.
  const [emailEmUso, setEmailEmUso] = useState<string | undefined>(undefined);

  const aoMudarSenha = (texto: string) => {
    setSenha(texto);
    setErro(undefined);
  };

  const aoGerar = async () => {
    if (exportando || !online) {
      return;
    }
    let confirmacao: ConfirmacaoDaAcao;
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
    setErro(undefined);
    const resultado = await exportar(confirmacao);
    setEmailEmUso(undefined);
    switch (resultado.tipo) {
      case 'compartilhado':
        setGerado(true);
        // A senha não fica na memória da tela depois do uso (S7).
        setSenha('');
        return;
      case 'indisponivel':
        setGerado(false);
        setErro(erroDaExportacao('compartilhamento_indisponivel'));
        return;
      case 'erro':
        setGerado(false);
        setErro(
          erroDaExportacao(
            chaveDoErro(resultado.erro, 'nenhum').geral ?? 'erro_servidor',
          ),
        );
        return;
      case 'descartada':
        return;
    }
  };

  const voltar = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/perfil/conta');
    }
  };

  const erroDoGoogle =
    erro?.lugar === 'google'
      ? erro.texto
      : google.erro === undefined
        ? undefined
        : textos.erros[google.erro];

  return (
    <ExportarDados
      metodo={comGoogle ? 'google' : 'senha'}
      googleDisponivel={google.disponivel}
      confirmacaoGoogle={
        // Durante o pedido, a confirmação usada continua na tela.
        emailEmUso !== undefined || exportando
          ? 'confirmado'
          : situacaoNaTela(google.situacao)
      }
      emailDoGoogle={emailEmUso ?? google.email ?? null}
      erroDoGoogle={erroDoGoogle}
      onConfirmarComGoogle={() => {
        setErro(undefined);
        void google.confirmar();
      }}
      situacao={exportando ? 'gerando' : gerado ? 'gerado' : 'inicial'}
      senha={senha}
      onMudarSenha={aoMudarSenha}
      semConexao={!online}
      {...(erro?.lugar === 'senha' && { erroDaSenha: erro.texto })}
      {...(erro?.lugar === 'geral' && { erro: erro.texto })}
      onGerar={() => {
        void aoGerar();
      }}
      onVoltar={voltar}
    />
  );
}
