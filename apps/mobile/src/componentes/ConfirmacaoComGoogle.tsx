import { Feather } from '@expo/vector-icons';
import { type ComponentRef, useRef } from 'react';
import { Text, View } from 'react-native';
import { texto as estiloDeTexto } from '../tema/texto';
import { cores, espaco } from '../tema/tokens';
import { textos } from '../textos/pt-BR';
import { Aviso } from './Aviso';
import { BotaoDoGoogle } from './BotaoDoGoogle';
import { useFocarQuando } from './utilitarios';

export type SituacaoDaConfirmacaoGoogle =
  | 'pendente'
  | 'aguardando'
  | 'confirmado';

export type PropsDaConfirmacaoComGoogle = {
  situacao: SituacaoDaConfirmacaoGoogle;
  /** E-mail da conta confirmada (só aparece em "confirmado"). */
  email?: string | null;
  /** Erro já traduzido (ex.: outra conta do Google); o bloco fica em pendente. */
  erro?: string;
  /** Falso: sem botão, só o aviso de indisponível (CA106). */
  disponivel: boolean;
  /** Sem conexão ou ação em andamento: o botão fica inativo. */
  desabilitado?: boolean;
  onConfirmar: () => void;
};

/**
 * Reautenticação da conta que entra com Google (D80, CA103), no lugar do campo
 * de senha de Excluir e Exportar. Vai dentro de um `Cartao` da tela.
 */
export function ConfirmacaoComGoogle({
  situacao,
  email,
  erro,
  disponivel,
  desabilitado = false,
  onConfirmar,
}: PropsDaConfirmacaoComGoogle) {
  const t = textos.confirmacaoGoogle;
  const refDoConfirmado = useRef<ComponentRef<typeof Text>>(null);
  const refDoBotao = useRef<ComponentRef<typeof View>>(null);
  // D5: confirmado, o foco vai ao texto; de volta a pendente com erro, ao botão.
  useFocarQuando(refDoConfirmado, disponivel && situacao === 'confirmado');
  useFocarQuando(
    refDoBotao,
    disponivel && situacao === 'pendente' && Boolean(erro),
    erro,
  );
  if (!disponivel) {
    return <Aviso variante="alerta" texto={t.indisponivel} />;
  }
  if (situacao === 'confirmado') {
    return (
      <View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: espaco.s,
        }}
      >
        <Feather
          name="check-circle"
          size={20}
          color={cores.sucesso}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <Text
          ref={refDoConfirmado}
          style={[
            estiloDeTexto('corpo', 'negrito'),
            { flex: 1, color: cores.texto },
          ]}
        >
          {email ? t.confirmado(email) : t.confirmadoSemEmail}
        </Text>
      </View>
    );
  }
  return (
    <View style={{ gap: espaco.m - 4 }}>
      <Text
        accessibilityRole="header"
        style={[estiloDeTexto('h3'), { color: cores.texto }]}
      >
        {t.titulo}
      </Text>
      <Text style={[estiloDeTexto('corpo'), { color: cores.textoSecundario }]}>
        {t.texto}
      </Text>
      <BotaoDoGoogle
        ref={refDoBotao}
        texto={textos.acessoGoogle.confirmar}
        tamanho="medio"
        carregando={situacao === 'aguardando'}
        textoCarregando={textos.acessoGoogle.aguardando}
        desabilitado={desabilitado}
        onPress={onConfirmar}
      />
      <View accessibilityLiveRegion="assertive">
        {erro ? (
          <View
            style={{
              flexDirection: 'row',
              gap: espaco.xs,
              alignItems: 'flex-start',
            }}
          >
            <Feather
              name="alert-circle"
              size={16}
              color={cores.erro}
              style={{ marginTop: 1 }}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
            <Text
              style={[estiloDeTexto('legenda'), { flex: 1, color: cores.erro }]}
            >
              {erro}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
