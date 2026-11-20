import { type ComponentRef, useRef } from 'react';
import { type TextInput, View } from 'react-native';
import {
  Aviso,
  Botao,
  CampoDeTexto,
  ConfirmacaoComGoogle,
  Motivo,
} from '../componentes';
import { espaco } from '../tema/tokens';
import { textos } from '../textos/pt-BR';
import {
  Cartao,
  FocarPrimeiroErro,
  ListaComMarcadores,
  Paragrafo,
  Rolavel,
  TituloDoCartao,
} from './base';
import type { PropsDeExportarDados } from './tipos';

export function ExportarDados({
  situacao,
  senha,
  onMudarSenha,
  erro,
  erroDaSenha,
  semConexao,
  onGerar,
  onVoltar,
  metodo = 'senha',
  googleDisponivel = false,
  confirmacaoGoogle = 'pendente',
  emailDoGoogle,
  erroDoGoogle,
  onConfirmarComGoogle,
}: PropsDeExportarDados) {
  const t = textos.exportarDados;
  const refSenha = useRef<ComponentRef<typeof TextInput>>(null);
  const gerando = situacao === 'gerando';
  // D80: a conta tem um só método; com Google, a confirmação substitui a senha.
  const comGoogle = metodo === 'google';
  const googleUtilizavel = googleDisponivel && Boolean(onConfirmarComGoogle);
  const semIdentidade = comGoogle
    ? !googleUtilizavel || confirmacaoGoogle !== 'confirmado'
    : senha.length === 0;
  const bloqueado = semIdentidade || Boolean(semConexao) || gerando;
  const motivo = semConexao
    ? t.semConexaoMotivo
    : !semIdentidade
      ? null
      : !comGoogle
        ? t.motivoSenha
        : googleUtilizavel
          ? textos.confirmacaoGoogle.motivo
          : // Indisponível (CA106): o aviso logo acima já diz o motivo.
            null;

  return (
    <Rolavel titulo={t.titulo} onVoltar={onVoltar} semConexao={semConexao}>
      {comGoogle ? null : (
        <FocarPrimeiroErro campos={[{ ref: refSenha, erro: erroDaSenha }]} />
      )}
      <Paragrafo texto={t.intro} />
      <Cartao gap={espaco.m - 4}>
        <TituloDoCartao texto={t.oQueVem} />
        <ListaComMarcadores
          itens={comGoogle ? [...t.itens, t.itemGoogle] : t.itens}
        />
        <Paragrafo texto={t.formato} secundario />
      </Cartao>
      <Aviso variante="info" texto={t.aviso} />
      {comGoogle ? (
        googleUtilizavel ? (
          <Cartao gap={espaco.m - 4}>
            <ConfirmacaoComGoogle
              situacao={confirmacaoGoogle}
              email={emailDoGoogle}
              erro={erroDoGoogle}
              disponivel
              desabilitado={Boolean(semConexao) || gerando}
              onConfirmar={() => onConfirmarComGoogle?.()}
            />
          </Cartao>
        ) : (
          <ConfirmacaoComGoogle
            situacao={confirmacaoGoogle}
            disponivel={false}
            onConfirmar={() => undefined}
          />
        )
      ) : (
        <CampoDeTexto
          rotulo={t.senha}
          tipo="senha"
          secureTextEntry
          valor={senha}
          onChangeText={onMudarSenha}
          ajuda={t.ajudaSenha}
          erro={erroDaSenha}
          inputRef={refSenha}
          rotuloMostrarSenha={t.mostrarSenha}
          rotuloOcultarSenha={t.ocultarSenha}
          editable={!gerando}
          returnKeyType="done"
        />
      )}
      <View style={{ gap: espaco.s }}>
        {situacao === 'gerado' ? (
          <Aviso variante="sucesso" texto={t.gerado} />
        ) : null}
        {erro ? <Aviso variante="erro" texto={erro} /> : null}
        <Botao
          texto={situacao === 'gerado' ? t.gerarDeNovo : t.gerar}
          carregando={gerando}
          textoCarregando={t.gerando}
          desabilitado={bloqueado}
          onPress={onGerar}
        />
        {motivo ? <Motivo texto={motivo} /> : null}
        <Botao texto={t.voltar} variante="contorno" onPress={onVoltar} />
      </View>
    </Rolavel>
  );
}
