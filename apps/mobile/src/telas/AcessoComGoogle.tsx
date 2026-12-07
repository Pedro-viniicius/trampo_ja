import { type ComponentRef, useRef } from 'react';
import { View } from 'react-native';
import { BotaoDoGoogle, Motivo, SeparadorOu } from '../componentes';
import { useFocarQuando } from '../componentes/utilitarios';
import { espaco } from '../tema/tokens';
import { textos } from '../textos/pt-BR';
import type { PropsDoAcessoComGoogle } from './tipos';

/** O botão do Google está ocupado (seletor aberto ou a API respondendo). */
export function googleOcupado({
  googleDisponivel = false,
  onContinuarComGoogle,
  etapaDoGoogle = 'ocioso',
}: Pick<
  PropsDoAcessoComGoogle,
  'googleDisponivel' | 'onContinuarComGoogle' | 'etapaDoGoogle'
>): boolean {
  return (
    googleDisponivel &&
    Boolean(onContinuarComGoogle) &&
    etapaDoGoogle !== 'ocioso'
  );
}

/**
 * "Continuar com Google" + separador "ou use seu e-mail" das telas públicas
 * (Entrada, Entrar e Cadastro; spec login-google). Oculto sem `googleDisponivel`
 * ou sem `onContinuarComGoogle` (CA106).
 */
export function AcessoComGoogle({
  googleDisponivel = false,
  onContinuarComGoogle,
  etapaDoGoogle = 'ocioso',
  focarGoogleAoMontar = false,
  semConexao = false,
  outraAcaoEmAndamento = false,
}: PropsDoAcessoComGoogle & {
  semConexao?: boolean;
  /** Envio por e-mail em andamento: o botão do Google fica inativo, sem motivo. */
  outraAcaoEmAndamento?: boolean;
}) {
  const refDoBotao = useRef<ComponentRef<typeof View>>(null);
  const visivel = googleDisponivel && Boolean(onContinuarComGoogle);
  // D1: ao voltar de "Falta pouco!" cancelada, o foco volta ao botão.
  useFocarQuando(refDoBotao, visivel && focarGoogleAoMontar);
  if (!visivel || !onContinuarComGoogle) return null;
  const ocupado = etapaDoGoogle !== 'ocioso';
  return (
    <View>
      <View style={{ gap: espaco.s }}>
        <BotaoDoGoogle
          ref={refDoBotao}
          texto={textos.acessoGoogle.continuar}
          tamanho="grande"
          carregando={ocupado}
          textoCarregando={
            etapaDoGoogle === 'entrando'
              ? textos.acessoGoogle.entrando
              : textos.acessoGoogle.aguardando
          }
          desabilitado={semConexao || outraAcaoEmAndamento}
          onPress={onContinuarComGoogle}
        />
        {semConexao && !ocupado ? (
          <Motivo texto={textos.acessoGoogle.semConexaoMotivo} />
        ) : null}
      </View>
      <SeparadorOu texto={textos.acessoGoogle.separador} />
    </View>
  );
}
