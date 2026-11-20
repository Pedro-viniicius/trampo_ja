import { type Href, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type EntradaComGoogleConcluida,
  useAcessoComGoogle,
} from '../../estado/acesso-com-google';
import { useConexao } from '../../estado/conexao';
import { useEntrar } from '../../estado/consultas/conta';
import { useFormularioDeAcesso } from '../../estado/formulario-de-acesso';
import { type Modo, useModo } from '../../estado/modo';
import { useNavegarUmaVez } from '../../estado/navegar-uma-vez';
import {
  type RetornoDaSessao,
  rotaParaAConta,
  useSessao,
} from '../../estado/sessao';
import { ConcluirCadastroComGoogle, Entrar } from '../../telas';
import { type ChaveDeErro, textos } from '../../textos/pt-BR';

const erro = (chave: ChaveDeErro | undefined) =>
  chave === undefined ? undefined : textos.erros[chave];

export default function RotaEntrar() {
  const router = useRouter();
  const { online } = useConexao();
  const { consumirRetorno } = useSessao();
  const formulario = useFormularioDeAcesso('entrar', useEntrar());
  const { mostrarAviso } = formulario;
  const retornoDaSessao = useRef<RetornoDaSessao>({});
  const retornoLido = useRef(false);
  // Toque duplo no link não empilha dois documentos (Q3).
  const abrirDocumento = useNavegarUmaVez();
  const { definirModo } = useModo();
  // CA75: a conta nova com Google escolhe o objetivo na tela "Falta pouco!".
  const [objetivo, setObjetivo] = useState<Modo | null>(null);

  // Com Google, a conta é a do e-mail que o Google devolveu (D43): a rota de
  // retorno só vale para ela (CA50). Conta nova vai completar o perfil.
  const aoEntrarComGoogle = useCallback(
    ({ email, contaNova }: EntradaComGoogleConcluida) => {
      if (contaNova) {
        router.replace('/perfil/editar?completar=1');
        return;
      }
      const rota = rotaParaAConta(retornoDaSessao.current, email);
      if (rota !== undefined) {
        router.replace(rota as Href);
      }
    },
    [router],
  );
  const google = useAcessoComGoogle(aoEntrarComGoogle);

  // Sessão expirada (CA14): mostra o aviso e guarda para onde voltar (e de
  // que conta). Num efeito, e uma vez só, porque ler o retorno o apaga da
  // sessão.
  useEffect(() => {
    if (retornoLido.current) {
      return;
    }
    retornoLido.current = true;
    const { rota, conta, aviso } = consumirRetorno();
    retornoDaSessao.current = {
      ...(rota !== undefined && { rota }),
      ...(conta !== undefined && { conta }),
    };
    if (aviso !== undefined) {
      mostrarAviso(aviso);
    }
  }, [consumirRetorno, mostrarAviso]);

  if (google.confirmacao !== null) {
    const { confirmacao } = google;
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
        onEscolherObjetivo={(modo) => {
          setObjetivo(modo);
          void definirModo(modo);
        }}
      />
    );
  }

  return (
    <Entrar
      {...google.botao}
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
      onEntrar={() => {
        google.limparErro();
        // O mesmo e-mail que o `enviar` deste render manda à API.
        const { email } = formulario;
        formulario.enviar(() => {
          // A rota só vale para a mesma conta (CA50). Sem ela, o guarda da
          // raiz leva ao Início.
          const rota = rotaParaAConta(retornoDaSessao.current, email);
          if (rota !== undefined) {
            router.replace(rota as Href);
          }
        });
      }}
      onIrParaCadastro={() => router.replace('/cadastro')}
      onVoltar={() =>
        router.canGoBack() ? router.back() : router.replace('/entrada')
      }
    />
  );
}
