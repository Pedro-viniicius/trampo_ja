import { Text, View } from 'react-native';
import { texto as estiloDeTexto } from '../tema/texto';
import { cores, espaco } from '../tema/tokens';

export type PropsDoSeparadorOu = {
  /** Ex.: "ou use seu e-mail". É lido pelo leitor de tela; as linhas não. */
  texto: string;
};

/** Linha, texto e linha: separa o "Continuar com Google" do formulário de e-mail. */
export function SeparadorOu({ texto }: PropsDoSeparadorOu) {
  const linha = (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        flexGrow: 1,
        flexBasis: 24,
        height: 1,
        backgroundColor: cores.divisor,
      }}
    />
  );
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: espaco.m - 4,
        marginVertical: espaco.s,
      }}
    >
      {linha}
      <Text
        style={[
          estiloDeTexto('legenda'),
          { color: cores.textoSecundario, flexShrink: 1, textAlign: 'center' },
        ]}
      >
        {texto}
      </Text>
      {linha}
    </View>
  );
}
