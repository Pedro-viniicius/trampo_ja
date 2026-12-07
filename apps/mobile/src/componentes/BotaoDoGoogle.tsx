import type { ComponentRef, Ref } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { texto as estiloDeTexto } from '../tema/texto';
import { cores, espaco, raio } from '../tema/tokens';
import { textos } from '../textos/pt-BR';
import { estiloDeFoco, useFoco } from './utilitarios';

/** Grande 56 (telas públicas), médio 48 (reautenticação). */
export type TamanhoDoBotaoDoGoogle = 'grande' | 'medio';

export type PropsDoBotaoDoGoogle = {
  /** "Continuar com Google" ou "Confirmar com Google"; nunca só "Google". */
  texto: string;
  onPress: () => void;
  tamanho?: TamanhoDoBotaoDoGoogle;
  /** Ocupado: spinner no lugar do "G", texto de ocupado e bloqueio de novo toque. */
  carregando?: boolean;
  textoCarregando?: string;
  desabilitado?: boolean;
  accessibilityHint?: string;
  /** Para a tela levar o foco do leitor de tela ao botão (ex.: depois de cancelar). */
  ref?: Ref<ComponentRef<typeof View>>;
};

const ALTURA: Record<TamanhoDoBotaoDoGoogle, number> = {
  grande: 56,
  medio: 48,
};

/** "G" oficial e multicolorido, do pacote de marca do Google (sem redesenho). */
const LOGO_DO_GOOGLE = require('../../assets/google-g.png');
const TAMANHO_DO_LOGO = 20;

/** Desabilitado: o botão inteiro (com o "G") a meia opacidade; isento de contraste. */
const OPACIDADE_DESABILITADO = 0.5;

/**
 * Botão "Continuar com Google" (D85, spec login-google): tema claro da diretriz
 * de marca do Google (branco, borda cinza, texto quase preto e "G" oficial; cores em `cores.google`),
 * com a Figtree 600 do app. Separado do `Botao` para as cores do Google não
 * virarem variante reutilizável.
 */
export function BotaoDoGoogle({
  texto,
  onPress,
  tamanho = 'grande',
  carregando = false,
  textoCarregando = textos.acessoGoogle.aguardando,
  desabilitado = false,
  accessibilityHint = textos.acessoGoogle.dica,
  ref,
}: PropsDoBotaoDoGoogle) {
  const { focado, aoFocar, aoDesfocar } = useFoco();
  const bloqueado = desabilitado || carregando;
  const inativo = desabilitado && !carregando;
  const rotulo = carregando ? textoCarregando : texto;
  const altura = ALTURA[tamanho];

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: bloqueado, busy: carregando }}
      disabled={bloqueado}
      onPress={onPress}
      onFocus={aoFocar}
      onBlur={aoDesfocar}
      style={({ pressed }) => [
        {
          minHeight: altura,
          alignSelf: 'stretch',
          borderRadius: raio.pill,
          borderWidth: 1,
          borderColor: cores.google.borda,
          backgroundColor:
            pressed && !bloqueado
              ? cores.google.fundoPressionado
              : cores.google.fundo,
          opacity: inativo ? OPACIDADE_DESABILITADO : 1,
          justifyContent: 'center',
        },
        focado && estiloDeFoco,
      ]}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: espaco.m - 4,
          paddingHorizontal: espaco.m,
          paddingVertical: espaco.xs,
        }}
      >
        {carregando ? (
          <ActivityIndicator size="small" color={cores.google.texto} />
        ) : (
          <Image
            source={LOGO_DO_GOOGLE}
            style={{ width: TAMANHO_DO_LOGO, height: TAMANHO_DO_LOGO }}
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no"
            testID="logo-do-google"
          />
        )}
        <Text
          style={[
            estiloDeTexto('botao'),
            {
              color: cores.google.texto,
              flexShrink: 1,
              textAlign: 'center',
            },
          ]}
        >
          {rotulo}
        </Text>
      </View>
    </Pressable>
  );
}
