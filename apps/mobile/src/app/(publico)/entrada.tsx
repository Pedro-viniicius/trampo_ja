import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  type EntradaComGoogleConcluida,
  useAcessoComGoogle,
} from '../../estado/acesso-com-google';
import { useConexao } from '../../estado/conexao';
import { type Modo, useModo } from '../../estado/modo';
import { useNavegarUmaVez } from '../../estado/navegar-uma-vez';
import { ConcluirCadastroComGoogle, Entrada } from '../../telas';
import { type ChaveDeErro, textos } from '../../textos/pt-BR';

const erro = (chave: ChaveDeErro | undefined) =>
  chave === undefined ? undefined : textos.erros[chave];

export default function RotaDaEntrada() {
  const router = useRouter();
  const { online } = useConexao();
  // Toque duplo no link não empilha dois documentos (Q3).
  const abrirDocumento = useNavegarUmaVez();
  const { definirModo } = useModo();
  // CA75: a conta nova com Google também escolhe o objetivo, na tela
  // "Falta pouco!", e o modo é gravado na hora da escolha.
  const [objetivo, setObjetivo] = useState<Modo | null>(null);

  // Conta nova vai completar o perfil (CA1); conta existente segue para o
  // Início pelo guarda da raiz.
  const aoEntrar = useCallback(
    ({ contaNova }: EntradaComGoogleConcluida) => {
      if (contaNova) {
        router.replace('/perfil/editar?completar=1');
      }
    },
    [router],
  );
  const google = useAcessoComGoogle(aoEntrar);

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
    <Entrada
      {...google.botao}
      semConexao={!online}
      erroGeral={erro(google.erro)}
      onCriarConta={() => router.push('/cadastro')}
      onJaTenhoConta={() => router.push('/entrar')}
      onTermos={() => abrirDocumento('/termos-de-uso')}
      onPolitica={() => abrirDocumento('/politica-de-privacidade')}
    />
  );
}
