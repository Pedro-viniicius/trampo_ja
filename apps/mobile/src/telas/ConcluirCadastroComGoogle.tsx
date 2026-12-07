import { Text, View } from 'react-native';
import { Aviso, Botao, Motivo } from '../componentes';
import { texto as estiloDeTexto } from '../tema/texto';
import { cores, espaco } from '../tema/tokens';
import { textos } from '../textos/pt-BR';
import { Formulario } from './base';
import { EscolhaDeObjetivo, TextoDeAceite } from './Cadastro';
import type { PropsDeConcluirCadastroComGoogle } from './tipos';

/**
 * Primeira entrada com Google (CA100, D79; spec login-google, "Falta pouco"):
 * mostra a conta do Google, o objetivo (como no Cadastro) e o texto do aceite
 * (D27, sem caixa de seleção). A conta só nasce no toque em "Criar conta".
 */
export function ConcluirCadastroComGoogle({
  email,
  criando,
  erro,
  semConexao = false,
  onCriarConta,
  onCancelar,
  onTermos,
  onPolitica,
  objetivo = null,
  onEscolherObjetivo,
}: PropsDeConcluirCadastroComGoogle) {
  const t = textos.concluirCadastroGoogle;
  const faltaObjetivo = Boolean(onEscolherObjetivo) && objetivo === null;
  const bloqueado = faltaObjetivo || semConexao;
  const motivo =
    semConexao && !criando
      ? t.semConexaoMotivo
      : faltaObjetivo
        ? textos.cadastro.escolhaObjetivo
        : null;
  const voltar = () => {
    if (!criando) onCancelar();
  };

  return (
    <Formulario
      titulo={t.titulo}
      focarTituloAoMontar
      onVoltar={voltar}
      semConexao={semConexao}
      rodape={
        <>
          <TextoDeAceite onTermos={onTermos} onPolitica={onPolitica} />
          <Botao
            texto={t.criarConta}
            tamanho="grande"
            textoCarregando={t.criando}
            carregando={criando}
            desabilitado={bloqueado}
            onPress={() => {
              if (!criando && !bloqueado) onCriarConta();
            }}
          />
          {motivo ? <Motivo texto={motivo} /> : null}
          <Botao
            texto={t.cancelar}
            variante="texto"
            desabilitado={criando}
            onPress={voltar}
          />
        </>
      }
    >
      {erro ? <Aviso variante="erro" texto={erro} /> : null}
      <View>
        <Text style={[estiloDeTexto('corpoG'), { color: cores.texto }]}>
          {email ? (
            <>
              {t.antesDoEmail}
              <Text style={estiloDeTexto('corpoG', 'negrito')}>{email}</Text>.
            </>
          ) : (
            t.semEmail
          )}
        </Text>
      </View>
      {onEscolherObjetivo ? (
        <EscolhaDeObjetivo
          objetivo={objetivo}
          onEscolher={onEscolherObjetivo}
        />
      ) : null}
      <View style={{ marginTop: espaco.xs }}>
        <Aviso variante="info" texto={textos.cadastro.privacidade} />
      </View>
    </Formulario>
  );
}
