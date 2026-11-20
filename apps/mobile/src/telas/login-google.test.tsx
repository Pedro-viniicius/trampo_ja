import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { BotaoDoGoogle, ConfirmacaoComGoogle } from '../componentes';
import { ATRASO_DO_FOCO_MS } from '../componentes/utilitarios';
import { cores } from '../tema/tokens';
import { textos } from '../textos/pt-BR';
import {
  Cadastro,
  ConcluirCadastroComGoogle,
  Entrada,
  Entrar,
  ExcluirConta,
  ExportarDados,
} from './index';

const noop = () => undefined;
const g = textos.acessoGoogle;

function canal(c: number): number {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
function luminancia(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * canal((n >> 16) & 255) +
    0.7152 * canal((n >> 8) & 255) +
    0.0722 * canal(n & 255)
  );
}
function contraste(a: string, b: string): number {
  const [maior, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return ((maior ?? 0) + 0.05) / ((menor ?? 0) + 0.05);
}

function achatar(estilo: unknown): Record<string, unknown> {
  if (Array.isArray(estilo)) return Object.assign({}, ...estilo.map(achatar));
  return typeof estilo === 'object' && estilo !== null
    ? (estilo as Record<string, unknown>)
    : {};
}

/** O `Pressable` desenha o estilo no próprio nó do botão. */
function estiloDoBotao(nome: string): Record<string, unknown> {
  return achatar(screen.getByRole('button', { name: nome }).props.style);
}

/** Algum ancestral do texto é um aviso de erro (`accessibilityRole="alert"`). */
function emAvisoDeErro(texto: string): boolean {
  for (let no = screen.getByText(texto).parent; no !== null; no = no.parent) {
    if (no.props.accessibilityRole === 'alert') return true;
  }
  return false;
}

describe('D85: cores do botão do Google (diretriz de marca, WCAG AA)', () => {
  const { fundo, fundoPressionado, borda, texto } = cores.google;

  it('segue o tema claro da diretriz do Google', () => {
    expect(cores.google).toEqual({
      fundo: '#FFFFFF',
      fundoPressionado: '#F2F2F2',
      borda: '#747775',
      texto: '#1F1F1F',
    });
  });

  it('texto passa 4,5:1 no repouso e no pressionado', () => {
    expect(contraste(texto, fundo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(texto, fundoPressionado)).toBeGreaterThanOrEqual(4.5);
  });

  it('a borda passa 3:1 (componente) sobre o botão e sobre o fundo do app', () => {
    expect(contraste(borda, fundo)).toBeGreaterThanOrEqual(3);
    expect(contraste(borda, cores.fundo)).toBeGreaterThanOrEqual(3);
  });
});

describe('BotaoDoGoogle', () => {
  it('é um botão com o texto, a dica e o "G" decorativo', async () => {
    const onPress = jest.fn();
    await render(<BotaoDoGoogle texto={g.continuar} onPress={onPress} />);
    const botao = screen.getByRole('button', { name: g.continuar });
    expect(botao).toHaveProp('accessibilityHint', g.dica);
    const logo = screen.getByTestId('logo-do-google', {
      includeHiddenElements: true,
    });
    expect(logo).toHaveProp('accessible', false);
    expect(logo).toHaveProp('importantForAccessibility', 'no');
    await fireEvent.press(botao);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('usa as cores do token, pílula e alvo de 56 (grande) ou 48 (médio)', async () => {
    await render(
      <>
        <BotaoDoGoogle texto={g.continuar} onPress={noop} />
        <BotaoDoGoogle texto={g.confirmar} tamanho="medio" onPress={noop} />
      </>,
    );
    const grande = estiloDoBotao(g.continuar);
    expect(grande).toMatchObject({
      minHeight: 56,
      borderWidth: 1,
      borderColor: cores.google.borda,
      backgroundColor: cores.google.fundo,
    });
    expect(estiloDoBotao(g.confirmar).minHeight).toBe(48);
  });

  it('ocupado: troca o texto, avisa `busy`, tira o "G" e não aceita toque', async () => {
    const onPress = jest.fn();
    await render(
      <BotaoDoGoogle
        texto={g.continuar}
        onPress={onPress}
        carregando
        textoCarregando={g.entrando}
      />,
    );
    const botao = screen.getByRole('button', { name: g.entrando });
    expect(botao).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ busy: true, disabled: true }),
    );
    expect(
      screen.queryByTestId('logo-do-google', { includeHiddenElements: true }),
    ).toBeNull();
    await fireEvent.press(botao);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('desabilitado: meia opacidade, sem trocar as cores da marca', async () => {
    const onPress = jest.fn();
    await render(
      <BotaoDoGoogle texto={g.continuar} onPress={onPress} desabilitado />,
    );
    expect(screen.getByRole('button', { name: g.continuar })).toBeDisabled();
    expect(estiloDoBotao(g.continuar)).toMatchObject({
      opacity: 0.5,
      backgroundColor: cores.google.fundo,
    });
    await fireEvent.press(screen.getByRole('button', { name: g.continuar }));
    expect(onPress).not.toHaveBeenCalled();
  });
});

const baseDeEntrar = {
  email: '',
  senha: '',
  erros: {},
  enviando: false,
  onMudarEmail: noop,
  onMudarSenha: noop,
  onEntrar: noop,
  onIrParaCadastro: noop,
};
const baseDeCadastro = {
  ...baseDeEntrar,
  onCriarConta: noop,
  onIrParaEntrar: noop,
  onPolitica: noop,
  onTermos: noop,
};

describe('CA99/CA106: "Continuar com Google" nas telas públicas', () => {
  const telas = [
    [
      'Entrada',
      (extra: object) => (
        <Entrada onCriarConta={noop} onJaTenhoConta={noop} {...extra} />
      ),
      textos.entrada.criarConta,
    ],
    [
      'Entrar',
      (extra: object) => <Entrar {...baseDeEntrar} {...extra} />,
      textos.entrar.entrar,
    ],
    [
      'Cadastro',
      (extra: object) => <Cadastro {...baseDeCadastro} {...extra} />,
      textos.cadastro.criarConta,
    ],
  ] as const;

  it.each(telas)(
    '%s: sem as props novas, fica como hoje (sem botão e sem separador)',
    async (_nome, desenhar) => {
      await render(desenhar({}));
      expect(screen.queryByRole('button', { name: g.continuar })).toBeNull();
      expect(screen.queryByText(g.separador)).toBeNull();
    },
  );

  it.each(telas)(
    '%s: `googleDisponivel: false` ou sem o callback esconde o botão',
    async (_nome, desenhar) => {
      await render(
        <>
          {desenhar({ googleDisponivel: false, onContinuarComGoogle: noop })}
          {desenhar({ googleDisponivel: true })}
        </>,
      );
      expect(screen.queryByRole('button', { name: g.continuar })).toBeNull();
    },
  );

  it.each(telas)(
    '%s: disponível, mostra o botão e o separador e chama o callback',
    async (_nome, desenhar) => {
      const onContinuarComGoogle = jest.fn();
      await render(desenhar({ googleDisponivel: true, onContinuarComGoogle }));
      expect(screen.getByText(g.separador)).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: g.continuar }));
      expect(onContinuarComGoogle).toHaveBeenCalledTimes(1);
    },
  );

  it.each(telas)(
    '%s: seletor aberto e API respondendo deixam o botão ocupado e a ação principal inativa',
    async (_nome, desenhar, principal) => {
      const onContinuarComGoogle = jest.fn();
      const props = { googleDisponivel: true, onContinuarComGoogle };
      const { rerender } = await render(
        desenhar({ ...props, etapaDoGoogle: 'aguardando' }),
      );
      const ocupado = screen.getByRole('button', { name: g.aguardando });
      expect(ocupado).toHaveProp(
        'accessibilityState',
        expect.objectContaining({ busy: true }),
      );
      expect(screen.getByRole('button', { name: principal })).toBeDisabled();
      await rerender(desenhar({ ...props, etapaDoGoogle: 'entrando' }));
      expect(screen.getByRole('button', { name: g.entrando })).toBeDisabled();
      await fireEvent.press(screen.getByRole('button', { name: g.entrando }));
      expect(onContinuarComGoogle).not.toHaveBeenCalled();
    },
  );

  it.each(telas)(
    '%s: sem conexão, o botão fica desabilitado com motivo',
    async (_nome, desenhar) => {
      const onContinuarComGoogle = jest.fn();
      await render(
        desenhar({
          googleDisponivel: true,
          onContinuarComGoogle,
          semConexao: true,
        }),
      );
      expect(screen.getByRole('button', { name: g.continuar })).toBeDisabled();
      expect(screen.getByText(g.semConexaoMotivo)).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: g.continuar }));
      expect(onContinuarComGoogle).not.toHaveBeenCalled();
    },
  );

  it('Entrar: durante o envio por e-mail, o botão do Google fica inativo', async () => {
    await render(
      <Entrar
        {...baseDeEntrar}
        enviando
        googleDisponivel
        onContinuarComGoogle={noop}
      />,
    );
    expect(screen.getByRole('button', { name: g.continuar })).toBeDisabled();
  });

  it('CA102: o erro de e-mail com senha aparece no aviso geral (Entrar e Entrada)', async () => {
    await render(
      <>
        <Entrar
          {...baseDeEntrar}
          erros={{ geral: textos.erros.email_com_senha }}
          googleDisponivel
          onContinuarComGoogle={noop}
        />
        <Entrada
          onCriarConta={noop}
          onJaTenhoConta={noop}
          erroGeral={textos.erros.sem_play_services}
          googleDisponivel
          onContinuarComGoogle={noop}
        />
      </>,
    );
    expect(emAvisoDeErro(textos.erros.email_com_senha)).toBe(true);
    expect(emAvisoDeErro(textos.erros.sem_play_services)).toBe(true);
  });
});

describe('CA100: confirmação da primeira entrada (Falta pouco)', () => {
  const t = textos.concluirCadastroGoogle;
  const base = {
    email: 'maria@exemplo.com',
    criando: false,
    onCriarConta: noop,
    onCancelar: noop,
    onTermos: noop,
    onPolitica: noop,
  };

  it('mostra o e-mail do Google e o texto do aceite do cadastro (D27, D79)', async () => {
    await render(<ConcluirCadastroComGoogle {...base} />);
    expect(screen.getByText(t.titulo)).toBeOnTheScreen();
    expect(
      screen.getByText(`${t.antesDoEmail}maria@exemplo.com.`),
    ).toBeOnTheScreen();
    expect(screen.getByText(textos.cadastro.aceite)).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: textos.cadastro.aceiteTermos }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('sem e-mail, fala da conta do Google', async () => {
    await render(<ConcluirCadastroComGoogle {...base} email={null} />);
    expect(screen.getByText(t.semEmail)).toBeOnTheScreen();
  });

  it('"Criar conta" e "Cancelar" chamam os callbacks', async () => {
    const onCriarConta = jest.fn();
    const onCancelar = jest.fn();
    await render(
      <ConcluirCadastroComGoogle
        {...base}
        onCriarConta={onCriarConta}
        onCancelar={onCancelar}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: t.criarConta }));
    await fireEvent.press(screen.getByRole('button', { name: t.cancelar }));
    expect(onCriarConta).toHaveBeenCalledTimes(1);
    expect(onCancelar).toHaveBeenCalledTimes(1);
  });

  it('com os cartões de objetivo, "Criar conta" espera a escolha', async () => {
    const onCriarConta = jest.fn();
    const onEscolherObjetivo = jest.fn();
    await render(
      <ConcluirCadastroComGoogle
        {...base}
        onCriarConta={onCriarConta}
        objetivo={null}
        onEscolherObjetivo={onEscolherObjetivo}
      />,
    );
    expect(screen.getByRole('button', { name: t.criarConta })).toBeDisabled();
    expect(screen.getByText(textos.cadastro.escolhaObjetivo)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(textos.cadastro.querTrampar));
    expect(onEscolherObjetivo).toHaveBeenCalledWith('freela');
  });

  it('objetivo vindo do Cadastro já habilita "Criar conta"', async () => {
    await render(
      <ConcluirCadastroComGoogle
        {...base}
        objetivo="contratante"
        onEscolherObjetivo={noop}
      />,
    );
    expect(
      screen.getByRole('button', { name: t.criarConta }),
    ).not.toBeDisabled();
  });

  it('criando: botão ocupado e "Cancelar" inativo', async () => {
    const onCancelar = jest.fn();
    await render(
      <ConcluirCadastroComGoogle {...base} criando onCancelar={onCancelar} />,
    );
    expect(screen.getByRole('button', { name: t.criando })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: t.cancelar }));
    expect(onCancelar).not.toHaveBeenCalled();
  });

  it('erro em aviso e sem conexão com motivo', async () => {
    await render(
      <ConcluirCadastroComGoogle
        {...base}
        erro={textos.erros.token_google_invalido}
        semConexao
      />,
    );
    expect(emAvisoDeErro(textos.erros.token_google_invalido)).toBe(true);
    expect(screen.getByRole('button', { name: t.criarConta })).toBeDisabled();
    expect(screen.getByText(t.semConexaoMotivo)).toBeOnTheScreen();
  });
});

describe('CA103 (D80): reautenticação com Google em Excluir e Exportar', () => {
  const c = textos.confirmacaoGoogle;
  const baseDeExcluir = {
    senha: '',
    onMudarSenha: noop,
    excluindo: false,
    onExcluir: noop,
    onExportar: noop,
    onCancelar: noop,
  };
  const baseDeExportar = {
    situacao: 'inicial' as const,
    senha: '',
    onMudarSenha: noop,
    onGerar: noop,
    onVoltar: noop,
  };
  const google = {
    metodo: 'google' as const,
    googleDisponivel: true,
    onConfirmarComGoogle: noop,
  };

  it('método senha (padrão): campo de senha e nenhum botão do Google', async () => {
    await render(
      <>
        <ExcluirConta {...baseDeExcluir} />
        <ExportarDados {...baseDeExportar} />
      </>,
    );
    expect(
      screen.getAllByLabelText(textos.excluirConta.senha).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: g.confirmar })).toBeNull();
  });

  it('Excluir, Google pendente: sem campo de senha, botão principal espera a confirmação', async () => {
    const onConfirmarComGoogle = jest.fn();
    await render(
      <ExcluirConta
        {...baseDeExcluir}
        {...google}
        onConfirmarComGoogle={onConfirmarComGoogle}
      />,
    );
    expect(screen.queryByLabelText(textos.excluirConta.senha)).toBeNull();
    expect(screen.getByText(c.titulo)).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: textos.excluirConta.excluir }),
    ).toBeDisabled();
    expect(screen.getByText(c.motivo)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: g.confirmar }));
    expect(onConfirmarComGoogle).toHaveBeenCalledTimes(1);
  });

  it('aguardando: o botão do Google fica ocupado', async () => {
    await render(
      <ExcluirConta
        {...baseDeExcluir}
        {...google}
        confirmacaoGoogle="aguardando"
      />,
    );
    expect(screen.getByRole('button', { name: g.aguardando })).toBeDisabled();
  });

  it('confirmado: mostra a conta e libera o diálogo de exclusão', async () => {
    await render(
      <ExcluirConta
        {...baseDeExcluir}
        {...google}
        confirmacaoGoogle="confirmado"
        emailDoGoogle="maria@exemplo.com"
      />,
    );
    expect(
      screen.getByText(c.confirmado('maria@exemplo.com')),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: g.confirmar })).toBeNull();
    expect(screen.queryByText(c.motivo)).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: textos.excluirConta.excluir }),
    );
    expect(
      screen.getByText(textos.excluirConta.dialogoTitulo),
    ).toBeOnTheScreen();
  });

  it('outra conta do Google: erro abaixo do botão, em pendente', async () => {
    await render(
      <ExcluirConta
        {...baseDeExcluir}
        {...google}
        erroDoGoogle={textos.erros.google_nao_confere}
      />,
    );
    expect(screen.getByText(textos.erros.google_nao_confere)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: g.confirmar })).toBeOnTheScreen();
  });

  it('CA106: Google indisponível mostra o aviso e mantém o botão principal inativo', async () => {
    await render(
      <>
        <ExcluirConta {...baseDeExcluir} metodo="google" />
        <ExportarDados
          {...baseDeExportar}
          metodo="google"
          googleDisponivel={false}
          onConfirmarComGoogle={noop}
        />
      </>,
    );
    expect(screen.getAllByText(c.indisponivel)).toHaveLength(2);
    expect(screen.queryByRole('button', { name: g.confirmar })).toBeNull();
    expect(
      screen.getByRole('button', { name: textos.excluirConta.excluir }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: textos.exportarDados.gerar }),
    ).toBeDisabled();
  });

  it('Exportar, Google confirmado: lista o identificador do Google e gera', async () => {
    const onGerar = jest.fn();
    await render(
      <ExportarDados
        {...baseDeExportar}
        {...google}
        confirmacaoGoogle="confirmado"
        emailDoGoogle="maria@exemplo.com"
        onGerar={onGerar}
      />,
    );
    expect(screen.queryByLabelText(textos.exportarDados.senha)).toBeNull();
    expect(screen.getByText(textos.exportarDados.itemGoogle)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: textos.exportarDados.gerar }),
    );
    expect(onGerar).toHaveBeenCalledTimes(1);
  });

  it('sem conexão: o botão do Google também fica inativo', async () => {
    await render(
      <ConfirmacaoComGoogle
        situacao="pendente"
        disponivel
        desabilitado
        onConfirmar={noop}
      />,
    );
    expect(screen.getByRole('button', { name: g.confirmar })).toBeDisabled();
  });
});

describe('D1/D5: foco do leitor de tela', () => {
  let focados: unknown[] = [];
  /** Deixa passar o atraso do foco (`useFocarQuando`). */
  const passarOAtrasoDoFoco = () =>
    act(() => {
      jest.advanceTimersByTime(ATRASO_DO_FOCO_MS);
    });
  beforeEach(() => {
    jest.useFakeTimers();
    focados = [];
    jest
      .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      .mockImplementation((alvo, evento) => {
        if (evento === 'focus') focados.push(alvo);
      });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  /** Rótulo (botão) ou texto (título) de quem recebeu o foco. */
  const rotuloDe = (alvo: unknown) => {
    const props = (alvo as { props?: Record<string, unknown> }).props ?? {};
    return props.accessibilityLabel ?? props.children;
  };
  /** O foco foi uma vez só, e para o elemento com este rótulo ou texto. */
  const focouSo = (texto: string) => {
    expect(focados.map(rotuloDe)).toEqual([texto]);
  };

  it('"Falta pouco!" leva o foco ao título ao montar', async () => {
    await render(
      <ConcluirCadastroComGoogle
        email="maria@exemplo.com"
        criando={false}
        onCriarConta={noop}
        onCancelar={noop}
        onTermos={noop}
        onPolitica={noop}
      />,
    );
    expect(focados).toHaveLength(0);
    await passarOAtrasoDoFoco();
    focouSo(textos.concluirCadastroGoogle.titulo);
  });

  it('o foco só vem depois do atraso; desmontar antes do prazo não foca (guarda do ref)', async () => {
    const tela = (
      <ConcluirCadastroComGoogle
        email="maria@exemplo.com"
        criando={false}
        onCriarConta={noop}
        onCancelar={noop}
        onTermos={noop}
        onPolitica={noop}
      />
    );
    const primeira = await render(tela);
    await act(() => {
      jest.advanceTimersByTime(ATRASO_DO_FOCO_MS - 1);
    });
    expect(focados).toHaveLength(0);
    await act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(focados).toHaveLength(1);

    focados = [];
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await primeira.unmount();
    const segunda = await render(tela);
    await act(() => {
      jest.advanceTimersByTime(ATRASO_DO_FOCO_MS - 1);
    });
    await segunda.unmount();
    await passarOAtrasoDoFoco();
    expect(focados).toHaveLength(0);
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();
  });

  it('ConfirmacaoComGoogle: `ativo` virar falso antes do prazo, com o botão ainda montado, cancela o foco', async () => {
    const erro = textos.erros.google_nao_confere;
    const { rerender } = await render(
      <ConfirmacaoComGoogle
        situacao="pendente"
        erro={erro}
        disponivel
        onConfirmar={noop}
      />,
    );
    await act(() => {
      jest.advanceTimersByTime(ATRASO_DO_FOCO_MS - 1);
    });
    await rerender(
      <ConfirmacaoComGoogle
        situacao="aguardando"
        erro={erro}
        disponivel
        onConfirmar={noop}
      />,
    );
    await passarOAtrasoDoFoco();
    expect(focados).toHaveLength(0);
  });

  it('ConfirmacaoComGoogle: `chave` nova (outro erro) antes do prazo reinicia a espera, com um foco só', async () => {
    const primeiro = textos.erros.google_nao_confere;
    const segundo = textos.erros.google_indisponivel;
    const desenhar = (erro: string) => (
      <ConfirmacaoComGoogle
        situacao="pendente"
        erro={erro}
        disponivel
        onConfirmar={noop}
      />
    );
    const { rerender } = await render(desenhar(primeiro));
    await act(() => {
      jest.advanceTimersByTime(ATRASO_DO_FOCO_MS - 1);
    });
    await rerender(desenhar(segundo));
    await act(() => {
      jest.advanceTimersByTime(ATRASO_DO_FOCO_MS - 1);
    });
    expect(focados).toHaveLength(0);
    await act(() => {
      jest.advanceTimersByTime(1);
    });
    focouSo(g.confirmar);
  });

  it.each([
    [
      'Entrada',
      (extra: object) => (
        <Entrada onCriarConta={noop} onJaTenhoConta={noop} {...extra} />
      ),
    ],
    ['Entrar', (extra: object) => <Entrar {...baseDeEntrar} {...extra} />],
    [
      'Cadastro',
      (extra: object) => <Cadastro {...baseDeCadastro} {...extra} />,
    ],
  ] as const)(
    '%s: `focarGoogleAoMontar` leva o foco ao botão do Google; sem ele, nada',
    async (_nome, desenhar) => {
      const props = { googleDisponivel: true, onContinuarComGoogle: noop };
      const { unmount } = await render(desenhar(props));
      expect(focados).toHaveLength(0);
      await passarOAtrasoDoFoco();
      expect(focados).toHaveLength(0);
      await unmount();
      await render(desenhar({ ...props, focarGoogleAoMontar: true }));
      await passarOAtrasoDoFoco();
      focouSo(g.continuar);
    },
  );

  it('`focarGoogleAoMontar` sem o Google disponível não foca nada', async () => {
    await render(<Entrar {...baseDeEntrar} focarGoogleAoMontar />);
    await passarOAtrasoDoFoco();
    expect(focados).toHaveLength(0);
  });

  it('ConfirmacaoComGoogle: confirmado foca o texto; erro de volta a pendente foca o botão', async () => {
    const { rerender } = await render(
      <ConfirmacaoComGoogle
        situacao="pendente"
        disponivel
        onConfirmar={noop}
      />,
    );
    await passarOAtrasoDoFoco();
    expect(focados).toHaveLength(0);
    await rerender(
      <ConfirmacaoComGoogle
        situacao="confirmado"
        email="maria@exemplo.com"
        disponivel
        onConfirmar={noop}
      />,
    );
    await passarOAtrasoDoFoco();
    focouSo(textos.confirmacaoGoogle.confirmado('maria@exemplo.com'));
    focados = [];
    await rerender(
      <ConfirmacaoComGoogle
        situacao="pendente"
        erro={textos.erros.google_nao_confere}
        disponivel
        onConfirmar={noop}
      />,
    );
    await passarOAtrasoDoFoco();
    focouSo(g.confirmar);
  });
});

describe('textos do login com Google', () => {
  it('tem as chaves de erro que o dev mapeia dos códigos da API', () => {
    for (const chave of [
      'token_google_invalido',
      'email_nao_verificado',
      'email_com_senha',
      'google_nao_confere',
      'google_indisponivel',
      'google_nao_configurado',
      'sem_play_services',
    ]) {
      expect(Object.keys(textos.erros)).toContain(chave);
    }
  });

  it('o aceite do cadastro com senha não mudou (D79)', () => {
    expect(textos.cadastro.aceite).toBe(
      'Ao criar a conta, você concorda com os Termos de uso e com a Política de privacidade.',
    );
  });
});
