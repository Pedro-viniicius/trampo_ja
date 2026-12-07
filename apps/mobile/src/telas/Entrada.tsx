import { ScrollView, Text, View } from 'react-native';
import { Aviso, Botao, CabecalhoGradiente, Logo } from '../componentes';
import { texto as estiloDeTexto } from '../tema/texto';
import { cores, espaco, larguraMaxima, margemDaTela } from '../tema/tokens';
import { textos } from '../textos/pt-BR';
import { AcessoComGoogle, googleOcupado } from './AcessoComGoogle';
import type { PropsDaEntrada } from './tipos';

/**
 * Primeira tela (spec, 02 · Entrada): faixa da marca com a logo, a frase em
 * `display` e as duas portas de entrada. Com o Google disponível, o
 * "Continuar com Google" vem antes delas (spec login-google).
 */
export function Entrada({
  onCriarConta,
  onJaTenhoConta,
  onPolitica,
  onTermos,
  semConexao = false,
  erroGeral,
  ...google
}: PropsDaEntrada) {
  const ocupado = googleOcupado(google);
  return (
    <View style={{ flex: 1, backgroundColor: cores.fundo }}>
      {/* Rola em paisagem ou com fonte grande; centraliza quando cabe. */}
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <CabecalhoGradiente>
          <Logo tamanho="grande" />
        </CabecalhoGradiente>
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: larguraMaxima,
              paddingHorizontal: margemDaTela,
              paddingVertical: espaco.l,
              gap: espaco.m,
            }}
          >
            <Text
              accessibilityRole="header"
              style={[
                estiloDeTexto('display'),
                { color: cores.texto, marginBottom: espaco.s },
              ]}
            >
              {textos.entrada.frase}
            </Text>
            {erroGeral ? <Aviso variante="erro" texto={erroGeral} /> : null}
            <AcessoComGoogle {...google} semConexao={semConexao} />
            <Botao
              texto={textos.entrada.criarConta}
              tamanho="grande"
              desabilitado={ocupado}
              onPress={onCriarConta}
            />
            <Botao
              texto={textos.entrada.jaTenhoConta}
              variante="contorno"
              tamanho="grande"
              desabilitado={ocupado}
              onPress={onJaTenhoConta}
            />
            {onTermos || onPolitica ? (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  columnGap: espaco.m,
                }}
              >
                {onTermos ? (
                  <Botao
                    texto={textos.cadastro.aceiteTermos}
                    variante="texto"
                    tamanho="pequeno"
                    larguraCheia={false}
                    onPress={onTermos}
                  />
                ) : null}
                {onPolitica ? (
                  <Botao
                    texto={textos.cadastro.aceitePolitica}
                    variante="texto"
                    tamanho="pequeno"
                    larguraCheia={false}
                    onPress={onPolitica}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
