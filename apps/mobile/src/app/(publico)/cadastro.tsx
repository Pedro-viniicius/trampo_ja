import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  type EntradaComGoogleConcluida,
  useAcessoComGoogle,
} from '../../estado/acesso-com-google';
import { useConexao } from '../../estado/conexao';
import { useCadastrar } from '../../estado/consultas/conta';
import { useFormularioDeAcesso } from '../../estado/formulario-de-acesso';
import { type Modo, useModo } from '../../estado/modo';
import { useNavegarUmaVez } from '../../estado/navegar-uma-vez';
import { Cadastro, ConcluirCadastroComGoogle } from '../../telas';
import { type ChaveDeErro, textos } from '../../textos/pt-BR';

const erro = (chave: ChaveDeErro | undefined) =>
  chave === undefined ? undefined : textos.erros[chave];

export default function RotaCadastro() {
  const router = useRouter();
  const { online } = useConexao();
  const formulario = useFormularioDeAcesso('cadastro', useCadastrar());
  // Toque duplo no link não empilha dois documentos (Q3).
  const abrirDocumento = useNavegarUmaVez();
  const { definirModo } = useModo();
  // CA75: o objetivo começa sem escolha ("Criar conta" espera por ela) e
  // grava o modo no aparelho na hora da escolha, sem API. Assim as abas já
  // abrem no modo certo quando a sessão começa.
  const [objetivo, setObjetivo] = useState<Modo | null>(null);
  const escolherObjetivo = (modo: Modo) => {
    setObjetivo(modo);
    void definirModo(modo);
  };

  // Conta nova com Google vai completar o perfil, como a do e-mail (CA1).
  // Conta que já existia segue para o Início pelo guarda da raiz.
  const aoEntrarComGoogle = useCallback(
    ({ contaNova }: EntradaComGoogleConcluida) => {
      if (contaNova) {
        router.replace('/perfil/editar?completar=1');
      }
    },
    [router],
  );
  const google = useAcessoComGoogle(aoEntrarComGoogle);

  if (google.confirmacao !== null) {
    const { confirmacao } = google;
    // O objetivo escolhido aqui segue para a tela "Falta pouco!".
    return (
      <ConcluirCadastroComGoogle
        email={confirmacao.email ?? null}
        criando={confirmacao.criando}
        erro={erro(confirmacao.erro)}
        semConexao={!online}
        onCriarConta={confirmacao.criarConta}
        onCancelar={confirmacao.cancelar}
        onTermos={() => abrirDocumento('/termos-de-uso')}
        onPolitica={() => abrirDocumento('/politica-de-privacidade')}
        objetivo={objetivo}
        onEscolherObjetivo={escolherObjetivo}
      />
    );
  }

  return (
    <Cadastro
      {...google.botao}
      objetivo={objetivo}
      onEscolherObjetivo={escolherObjetivo}
      email={formulario.email}
      senha={formulario.senha}
      erros={{
        email: erro(formulario.erros.email),
        senha: erro(formulario.erros.senha),
        // O erro do Google some quando a pessoa envia pelo e-mail.
        geral: erro(google.erro ?? formulario.erros.geral),
      }}
      enviando={formulario.enviando}
      semConexao={!online}
      onMudarEmail={formulario.mudarEmail}
      onMudarSenha={formulario.mudarSenha}
      onCriarConta={() => {
        google.limparErro();
        // Conta nova não tem perfil: vai direto completá-lo (CA1).
        formulario.enviar(() => router.replace('/perfil/editar?completar=1'));
      }}
      onIrParaEntrar={() => router.replace('/entrar')}
      // `push` mantém o Cadastro na pilha: ao voltar, o rascunho continua.
      onTermos={() => abrirDocumento('/termos-de-uso')}
      onPolitica={() => abrirDocumento('/politica-de-privacidade')}
      onVoltar={() =>
        router.canGoBack() ? router.back() : router.replace('/entrada')
      }
    />
  );
}
