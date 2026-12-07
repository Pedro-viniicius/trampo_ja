/**
 * Login com Google nas rotas (etapa 12 de `docs/produto/planos/login-google.md`):
 * Entrada, Entrar e Cadastro com "Continuar com Google" (CA99, CA100, CA102,
 * CA106), o retorno da sessão expirada (CA50) e a confirmação com Google em
 * Excluir conta e Exportar dados (CA103). O ID token fica fora de URL,
 * `testID`, caches e `console` (CA104). O SDK nativo nunca roda: a porta é o
 * fake `criarLoginGoogleFalso`.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';
import { BackHandler, Text } from 'react-native';
import LayoutDaAreaAutenticada from '../../app/(app)/_layout';
import RotaDeContaEPrivacidade from '../../app/(app)/perfil/conta';
import RotaDeExcluirConta from '../../app/(app)/perfil/excluir';
import RotaDeExportarDados from '../../app/(app)/perfil/exportar';
import { ATRASO_DO_FOCO_MS } from '../../componentes/utilitarios';
import { criarArmazenamentoEmMemoria } from '../../estado/armazenamento-token';
import { useMeuPerfil } from '../../estado/consultas/perfil';
import { compartilharExportacao } from '../../estado/exportacao';
import { impressaoDaConta, type Sessao, useSessao } from '../../estado/sessao';
import { textos } from '../../textos/pt-BR';
import { criarFetchFalso, type FetchFalso } from '../fetch-falso';
import {
  criarLoginGoogleFalso,
  EMAIL_DO_GOOGLE_DE_TESTE,
  ID_TOKEN_DE_TESTE,
  type LoginGoogleFalso,
  sucessoDoGoogle,
} from '../login-google-falso';
import {
  type MapaDeRotas,
  type RotasRenderizadas,
  renderizarRotas,
  TOKEN_DE_TESTE,
} from './apoio';

// A folha de compartilhamento fica de fora: o teste decide o que ela devolve.
jest.mock('../../estado/exportacao', () => ({
  ...jest.requireActual('../../estado/exportacao'),
  compartilharExportacao: jest.fn(),
}));

const compartilhar = jest.mocked(compartilharExportacao);

const TOKEN_NOVO = 'token-da-sessao-google';
const OUTRO_EMAIL = 'outra.pessoa@exemplo.com';
const GOOGLE = 'POST /sessoes/google';
const EXCLUSAO = 'POST /contas/eu/exclusao';
const EXPORTACAO = 'POST /contas/eu/exportacao';
const DADOS_EXPORTADOS = { formato: 'trampo-ja.exportacao.v1' };
const MEU_PERFIL = {
  nome: 'Maria Souza',
  cidade: 'Lavras',
  descricao: null,
  habilidades: ['pintura'],
  completo: true,
};

const tGoogle = textos.acessoGoogle;
const tConcluir = textos.concluirCadastroGoogle;
const tConfirmacao = textos.confirmacaoGoogle;
const tExcluir = textos.excluirConta;
const tExportar = textos.exportarDados;

// --- Rotas stub da área autenticada (telas públicas reais) ---

let sessaoVista: Sessao | undefined;

function StubInicio() {
  sessaoVista = useSessao();
  return <Text>stub: início</Text>;
}

function StubEditarPerfil() {
  const { completar } = useLocalSearchParams<{ completar?: string }>();
  return <Text>{`stub: editar perfil, completar=${completar ?? ''}`}</Text>;
}

/** Rota autenticada que pede `GET /perfis/eu` ao montar (para o 401). */
function StubTrampo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { carregando } = useMeuPerfil();
  return <Text>{`stub: trampo ${id}${carregando ? ', carregando' : ''}`}</Text>;
}

const ROTAS_DA_AREA: MapaDeRotas = {
  '(app)/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(app)/index': StubInicio,
  '(app)/perfil/editar': StubEditarPerfil,
  '(app)/trampos/[id]': StubTrampo,
};

/** Excluir e Exportar reais, com o layout real da área logada. */
const ROTAS_DE_CONTA: MapaDeRotas = {
  '(app)/_layout': LayoutDaAreaAutenticada,
  '(app)/perfil/conta': RotaDeContaEPrivacidade,
  '(app)/perfil/excluir': RotaDeExcluirConta,
  '(app)/perfil/exportar': RotaDeExportarDados,
};

// --- Apoio ---

const METODOS_DO_CONSOLE = ['log', 'info', 'warn', 'error', 'debug'] as const;
let chamadasDoConsole: unknown[][] = [];
let rotasAbertas: RotasRenderizadas | null = null;

beforeEach(() => {
  sessaoVista = undefined;
  rotasAbertas = null;
  compartilhar.mockReset();
  compartilhar.mockResolvedValue('compartilhado');
  chamadasDoConsole = [];
  for (const metodo of METODOS_DO_CONSOLE) {
    jest.spyOn(console, metodo).mockImplementation((...args: unknown[]) => {
      chamadasDoConsole.push(args);
    });
  }
});

afterEach(async () => {
  const chamadas = chamadasDoConsole;
  const rotas = rotasAbertas;
  try {
    // CA104: o ID token não fica nos caches depois de usado (a mutação que o
    // levou sai do cache, como a do Cadastro com a senha).
    if (rotas !== null) {
      await waitFor(() => semIdTokenNosCaches(rotas));
    }
  } finally {
    jest.restoreAllMocks();
  }
  // Nada no `console` (nem o ID token, nem o e-mail, nem o token da sessão).
  expect(chamadas).toEqual([]);
});

async function abrirPublico(
  url: string,
  {
    fetch = criarFetchFalso(),
    loginGoogle = criarLoginGoogleFalso(),
    armazenamento = criarArmazenamentoEmMemoria(),
  }: {
    fetch?: FetchFalso;
    loginGoogle?: LoginGoogleFalso;
    armazenamento?: ReturnType<typeof criarArmazenamentoEmMemoria>;
  } = {},
) {
  rotasAbertas = await renderizarRotas(ROTAS_DA_AREA, {
    initialUrl: url,
    fetch,
    loginGoogle,
    armazenamento,
  });
  return rotasAbertas;
}

async function abrirConta(
  url: string,
  fetch: FetchFalso,
  loginGoogle: LoginGoogleFalso = criarLoginGoogleFalso(),
) {
  rotasAbertas = await renderizarRotas(ROTAS_DE_CONTA, {
    initialUrl: url,
    fetch: fetch
      .responder('GET /perfis/eu', { corpo: MEU_PERFIL })
      .responder('DELETE /sessoes', { status: 204 }),
    loginGoogle,
    // Sessão aberta com Google (D80).
    armazenamento: criarArmazenamentoEmMemoria(
      TOKEN_DE_TESTE,
      impressaoDaConta(EMAIL_DO_GOOGLE_DE_TESTE),
      'google',
    ),
  });
  return rotasAbertas;
}

function pedidos(fetch: FetchFalso, rota: string) {
  const [metodo, caminho] = rota.split(' ');
  return fetch.requisicoes.filter(
    (r) => r.metodo === metodo && r.caminho === caminho,
  );
}

function botaoDoGoogle() {
  return screen.getByRole('button', { name: tGoogle.continuar });
}

async function continuarComGoogle() {
  await fireEvent.press(
    await screen.findByRole('button', { name: tGoogle.continuar }),
  );
}

/** "Criar conta" da tela "Falta pouco!" (há outros "Criar conta" no app). */
function botaoCriarConta() {
  return screen.getByRole('button', { name: tConcluir.criarConta });
}

async function escolherObjetivo() {
  await fireEvent.press(
    screen.getByRole('radio', { name: textos.cadastro.querTrampar }),
  );
}

/** Deixa terminar o que os pedidos em curso dispararam. */
async function assentar() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(50);
  });
}

/**
 * CA104: o ID token fora dos caches do TanStack (vale também depois do teste,
 * com a árvore já desmontada).
 */
function semIdTokenNosCaches(rotas: RotasRenderizadas) {
  const caches = JSON.stringify([
    rotas.queryClient
      .getQueryCache()
      .getAll()
      .map((q) => q.state),
    rotas.queryClient
      .getMutationCache()
      .getAll()
      .map((m) => m.state),
  ]);
  expect(caches).not.toContain(ID_TOKEN_DE_TESTE);
}

/**
 * CA104, com o ID token guardado no hook (confirmação aberta ou "Confirmado
 * com Google"): nada dele na tela, em `testID`, na URL nem nos caches.
 */
async function semIdTokenNaTela() {
  expect(screen.queryAllByTestId(new RegExp(ID_TOKEN_DE_TESTE))).toHaveLength(
    0,
  );
  expect(screen.queryByText(new RegExp(ID_TOKEN_DE_TESTE))).toBeNull();
  if (rotasAbertas !== null) {
    expect(rotasAbertas.getPathnameWithParams()).not.toContain(
      ID_TOKEN_DE_TESTE,
    );
    const rotas = rotasAbertas;
    // A mutação que levou o ID token sai do cache logo depois (`reset()` e
    // `gcTime: 0`).
    await waitFor(() => semIdTokenNosCaches(rotas));
  }
}

// --- CA106: o botão só aparece com o Google disponível ---

describe('botão "Continuar com Google" (CA106)', () => {
  it.each(['/entrada', '/entrar', '/cadastro'])(
    'em %s não aparece sem o Google (padrão das rotas de teste)',
    async (url) => {
      rotasAbertas = await renderizarRotas(ROTAS_DA_AREA, { initialUrl: url });
      await waitFor(() => expect(screen).toHavePathname(url));
      expect(
        screen.queryByRole('button', { name: tGoogle.continuar }),
      ).toBeNull();
      expect(screen.queryByText(tGoogle.separador)).toBeNull();
    },
  );

  it.each(['/entrada', '/entrar', '/cadastro'])(
    'em %s aparece com o Google disponível',
    async (url) => {
      await abrirPublico(url);
      expect(
        await screen.findByRole('button', { name: tGoogle.continuar }),
      ).toBeEnabled();
      expect(screen.getByText(tGoogle.separador)).toBeOnTheScreen();
    },
  );
});

// --- CA99: conta existente entra ---

describe('conta existente entra com Google (CA99)', () => {
  it.each(['/entrada', '/entrar', '/cadastro'])(
    'de %s: POST /sessoes/google só com o ID token e o Início',
    async (url) => {
      const fetch = criarFetchFalso().responder(GOOGLE, {
        corpo: { token: TOKEN_NOVO },
      });
      const { armazenamento, loginGoogle } = await abrirPublico(url, {
        fetch,
      });

      await continuarComGoogle();

      expect(await screen.findByText('stub: início')).toBeOnTheScreen();
      expect(screen).toHavePathname('/');
      expect(loginGoogle.chamadas()).toBe(1);
      expect(pedidos(fetch, GOOGLE)).toHaveLength(1);
      expect(pedidos(fetch, GOOGLE)[0]?.corpo).toEqual({
        idToken: ID_TOKEN_DE_TESTE,
      });
      expect(armazenamento.atual()).toBe(TOKEN_NOVO);
      expect(armazenamento.metodoAtual()).toBe('google');
      // A impressão do e-mail do Google (D43), não o e-mail.
      expect(armazenamento.contaAtual()).toBe(
        impressaoDaConta(EMAIL_DO_GOOGLE_DE_TESTE),
      );
      expect(sessaoVista?.status).toBe('autenticado');
      expect(sessaoVista?.metodo()).toBe('google');
    },
  );

  it('"Aguardando o Google…" enquanto a escolha de conta está aberta', async () => {
    const loginGoogle = criarLoginGoogleFalso();
    const escolha = loginGoogle.adiar();
    const fetch = criarFetchFalso().responder(GOOGLE, {
      corpo: { token: TOKEN_NOVO },
    });
    await abrirPublico('/entrar', { fetch, loginGoogle });

    await continuarComGoogle();

    const aguardando = await screen.findByRole('button', {
      name: tGoogle.aguardando,
    });
    expect(aguardando).toBeDisabled();
    expect(pedidos(fetch, GOOGLE)).toHaveLength(0);

    await act(async () => {
      escolha.resolver(sucessoDoGoogle());
    });

    expect(await screen.findByText('stub: início')).toBeOnTheScreen();
    expect(pedidos(fetch, GOOGLE)).toHaveLength(1);
  });

  it('cancelar a escolha de conta não faz nada', async () => {
    const loginGoogle = criarLoginGoogleFalso();
    loginGoogle.responder({ tipo: 'cancelado' });
    const fetch = criarFetchFalso();
    const { armazenamento } = await abrirPublico('/entrada', {
      fetch,
      loginGoogle,
    });

    await continuarComGoogle();
    await assentar();

    expect(botaoDoGoogle()).toBeEnabled();
    expect(screen).toHavePathname('/entrada');
    expect(fetch.requisicoes).toHaveLength(0);
    expect(armazenamento.atual()).toBeNull();
    expect(screen.queryByText(tConcluir.titulo)).toBeNull();
  });

  it('falha do Google mostra o aviso geral e não chama a API', async () => {
    const loginGoogle = criarLoginGoogleFalso();
    loginGoogle.responder({ tipo: 'falha' });
    const fetch = criarFetchFalso();
    await abrirPublico('/entrar', { fetch, loginGoogle });

    await continuarComGoogle();

    expect(
      await screen.findByText(textos.erros.google_indisponivel),
    ).toBeOnTheScreen();
    expect(fetch.requisicoes).toHaveLength(0);
    expect(screen).toHavePathname('/entrar');
  });

  it.each([
    ['401 token_google_invalido', 401, 'token_google_invalido'],
    ['403 email_nao_verificado', 403, 'email_nao_verificado'],
  ] as const)('%s mostra o aviso geral', async (_nome, status, codigo) => {
    const fetch = criarFetchFalso().responder(GOOGLE, {
      status,
      corpo: { erro: codigo },
    });
    const { armazenamento } = await abrirPublico('/entrada', { fetch });

    await continuarComGoogle();

    expect(await screen.findByText(textos.erros[codigo])).toBeOnTheScreen();
    expect(armazenamento.atual()).toBeNull();
    expect(botaoDoGoogle()).toBeEnabled();
  });
});

// --- CA50: o retorno da sessão expirada vale só para a mesma conta ---

describe('sessão expirada e Google (CA50, D43)', () => {
  it.each([
    [
      'da mesma conta volta à rota de antes',
      EMAIL_DO_GOOGLE_DE_TESTE,
      '/trampos/t-42',
    ],
    ['de outra conta vai ao Início', OUTRO_EMAIL, '/'],
  ])('o login com Google %s', async (_nome, emailDoGoogle, destino) => {
    const loginGoogle = criarLoginGoogleFalso({
      padrao: sucessoDoGoogle(ID_TOKEN_DE_TESTE, emailDoGoogle),
    });
    const fetch = criarFetchFalso()
      .responder('GET /perfis/eu', [
        { status: 401, corpo: { erro: 'sessao_expirada' } },
        { status: 404, corpo: { erro: 'nao_encontrado' } },
      ])
      .responder(GOOGLE, { corpo: { token: TOKEN_NOVO } });
    const { armazenamento } = await abrirPublico('/trampos/t-42', {
      fetch,
      loginGoogle,
      armazenamento: criarArmazenamentoEmMemoria(
        TOKEN_DE_TESTE,
        impressaoDaConta(EMAIL_DO_GOOGLE_DE_TESTE),
        'google',
      ),
    });
    expect(
      await screen.findByText(textos.erros.sessao_expirada),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname('/entrar');

    await continuarComGoogle();

    await waitFor(() => expect(screen).toHavePathname(destino));
    expect(
      await screen.findByText(
        destino === '/' ? 'stub: início' : 'stub: trampo t-42',
      ),
    ).toBeOnTheScreen();
    expect(armazenamento.atual()).toBe(TOKEN_NOVO);
    expect(armazenamento.contaAtual()).toBe(impressaoDaConta(emailDoGoogle));
  });
});

// --- CA100: primeira entrada pede a confirmação ---

function respostasDaPrimeiraEntrada(): FetchFalso {
  return criarFetchFalso().responder(GOOGLE, (requisicao) =>
    (requisicao.corpo as { aceiteDosTermos?: boolean }).aceiteDosTermos === true
      ? { status: 201, corpo: { token: TOKEN_NOVO } }
      : { status: 409, corpo: { erro: 'aceite_obrigatorio' } },
  );
}

describe('primeira entrada com Google (CA100)', () => {
  it.each(['/entrada', '/entrar'])(
    'de %s: "Falta pouco!", objetivo, "Criar conta" com o aceite e completar perfil',
    async (url) => {
      const fetch = respostasDaPrimeiraEntrada();
      const { armazenamento, armazenamentoDoModo } = await abrirPublico(url, {
        fetch,
      });

      await continuarComGoogle();

      expect(await screen.findByText(tConcluir.titulo)).toBeOnTheScreen();
      await semIdTokenNaTela();
      expect(
        screen.getByText(EMAIL_DO_GOOGLE_DE_TESTE, { exact: false }),
      ).toBeOnTheScreen();
      expect(screen).toHavePathname(url);
      expect(armazenamento.atual()).toBeNull();
      // Sem objetivo, "Criar conta" fica inativo (CA75).
      expect(botaoCriarConta()).toBeDisabled();

      await escolherObjetivo();
      await fireEvent.press(botaoCriarConta());

      expect(
        await screen.findByText('stub: editar perfil, completar=1'),
      ).toBeOnTheScreen();
      expect(screen).toHavePathname('/perfil/editar');
      const corpos = pedidos(fetch, GOOGLE).map((r) => r.corpo);
      expect(corpos).toEqual([
        { idToken: ID_TOKEN_DE_TESTE },
        { idToken: ID_TOKEN_DE_TESTE, aceiteDosTermos: true },
      ]);
      expect(armazenamento.atual()).toBe(TOKEN_NOVO);
      expect(armazenamento.metodoAtual()).toBe('google');
      expect(armazenamentoDoModo.atual()).toBe('freela');
    },
  );

  it('do Cadastro: o objetivo já escolhido vale na confirmação', async () => {
    const fetch = respostasDaPrimeiraEntrada();
    const { armazenamento } = await abrirPublico('/cadastro', { fetch });
    await screen.findByText(textos.cadastro.privacidade);
    await escolherObjetivo();

    await continuarComGoogle();

    expect(await screen.findByText(tConcluir.titulo)).toBeOnTheScreen();
    await semIdTokenNaTela();
    expect(
      screen.getByRole('radio', { name: textos.cadastro.querTrampar }),
    ).toBeChecked();
    await fireEvent.press(botaoCriarConta());

    expect(
      await screen.findByText('stub: editar perfil, completar=1'),
    ).toBeOnTheScreen();
    expect(pedidos(fetch, GOOGLE)).toHaveLength(2);
    expect(armazenamento.atual()).toBe(TOKEN_NOVO);
  });

  it('"Cancelar" volta à tela sem criar a conta', async () => {
    const fetch = respostasDaPrimeiraEntrada();
    const { armazenamento } = await abrirPublico('/entrada', { fetch });

    await continuarComGoogle();
    await screen.findByText(tConcluir.titulo);
    await fireEvent.press(
      screen.getByRole('button', { name: tConcluir.cancelar }),
    );

    expect(await screen.findByText(textos.entrada.frase)).toBeOnTheScreen();
    expect(screen.queryByText(tConcluir.titulo)).toBeNull();
    expect(screen).toHavePathname('/entrada');
    expect(pedidos(fetch, GOOGLE)).toHaveLength(1);
    expect(armazenamento.atual()).toBeNull();
  });

  it('erro passageiro na criação fica na confirmação e permite tentar de novo', async () => {
    const fetch = criarFetchFalso().responder(GOOGLE, [
      { status: 409, corpo: { erro: 'aceite_obrigatorio' } },
      { falhaDeRede: true },
      { status: 201, corpo: { token: TOKEN_NOVO } },
    ]);
    const { armazenamento } = await abrirPublico('/entrar', { fetch });

    await continuarComGoogle();
    await screen.findByText(tConcluir.titulo);
    await escolherObjetivo();
    await fireEvent.press(botaoCriarConta());

    expect(await screen.findByText(textos.erros.sem_conexao)).toBeOnTheScreen();
    expect(screen.getByText(tConcluir.titulo)).toBeOnTheScreen();
    await semIdTokenNaTela();
    expect(armazenamento.atual()).toBeNull();

    await fireEvent.press(botaoCriarConta());

    expect(
      await screen.findByText('stub: editar perfil, completar=1'),
    ).toBeOnTheScreen();
    expect(pedidos(fetch, GOOGLE)[2]?.corpo).toEqual({
      idToken: ID_TOKEN_DE_TESTE,
      aceiteDosTermos: true,
    });
  });
});

// --- R2/D2/Q1: voltar na "Falta pouco!" ---

type OuvinteDoVoltar = Parameters<typeof BackHandler.addEventListener>[1];

/**
 * O `BackHandler` do jest-expo (plataforma iOS) não guarda ouvintes: este
 * espião guarda os que as telas e a navegação registram e `pressionar()` os
 * chama como o Android, do último ao primeiro, até um devolver `true`.
 * Devolve se alguém tratou o toque (senão, o app fecharia).
 */
function capturarVoltarDoSistema() {
  const ouvintes: OuvinteDoVoltar[] = [];
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_nome, ouvinte) => {
      ouvintes.push(ouvinte);
      return {
        remove: () => {
          const indice = ouvintes.indexOf(ouvinte);
          if (indice !== -1) {
            ouvintes.splice(indice, 1);
          }
        },
      };
    });
  return async function pressionar(): Promise<boolean> {
    let tratado = false;
    await act(async () => {
      for (let i = ouvintes.length - 1; i >= 0 && !tratado; i -= 1) {
        tratado = ouvintes[i]?.(undefined as never) === true;
      }
    });
    return tratado;
  };
}

describe('voltar na "Falta pouco!" (R2, D2, Q1)', () => {
  it.each([
    ['/entrada', textos.entrada.frase],
    ['/entrar', textos.entrar.senha],
    ['/cadastro', textos.cadastro.privacidade],
  ])(
    'em %s, o voltar do sistema cancela e fica na tela de origem',
    async (url, marcaDaOrigem) => {
      const pressionarVoltar = capturarVoltarDoSistema();
      const fetch = respostasDaPrimeiraEntrada();
      const { armazenamento } = await abrirPublico('/entrada', { fetch });
      if (url === '/entrar') {
        await fireEvent.press(
          await screen.findByRole('button', {
            name: textos.entrada.jaTenhoConta,
          }),
        );
      } else if (url === '/cadastro') {
        await fireEvent.press(
          await screen.findByRole('button', {
            name: textos.entrada.criarConta,
          }),
        );
      }
      await waitFor(() => expect(screen).toHavePathname(url));
      await continuarComGoogle();
      await screen.findByText(tConcluir.titulo);

      // Tratado: nem o app fecha, nem a pilha volta.
      expect(await pressionarVoltar()).toBe(true);
      await assentar();

      expect(screen.queryByText(tConcluir.titulo)).toBeNull();
      expect(screen).toHavePathname(url);
      expect(
        (await screen.findAllByText(marcaDaOrigem)).length +
          screen.queryAllByLabelText(marcaDaOrigem).length,
      ).toBeGreaterThan(0);
      expect(botaoDoGoogle()).toBeEnabled();
      // Nenhuma conta: só o primeiro pedido, sem o aceite.
      expect(pedidos(fetch, GOOGLE).map((r) => r.corpo)).toEqual([
        { idToken: ID_TOKEN_DE_TESTE },
      ]);
      expect(armazenamento.atual()).toBeNull();

      // Fora da confirmação, o voltar volta a ser da navegação.
      if (url !== '/entrada') {
        expect(await pressionarVoltar()).toBe(true);
        await waitFor(() => expect(screen).toHavePathname('/entrada'));
      }
    },
  );

  it('com os Termos abertos por cima, o voltar do sistema fecha os Termos e a confirmação fica', async () => {
    const pressionarVoltar = capturarVoltarDoSistema();
    const fetch = respostasDaPrimeiraEntrada();
    await abrirPublico('/entrar', { fetch });
    await continuarComGoogle();
    await screen.findByText(tConcluir.titulo);
    await fireEvent.press(
      screen.getByRole('button', { name: textos.cadastro.aceiteTermos }),
    );
    await waitFor(() => expect(screen).toHavePathname('/termos-de-uso'));

    expect(await pressionarVoltar()).toBe(true);

    await waitFor(() => expect(screen).toHavePathname('/entrar'));
    expect(await screen.findByText(tConcluir.titulo)).toBeOnTheScreen();
    expect(pedidos(fetch, GOOGLE)).toHaveLength(1);
  });

  it('durante "Criando conta…", o voltar do sistema é ignorado', async () => {
    const pressionarVoltar = capturarVoltarDoSistema();
    const fetch = criarFetchFalso().responder(GOOGLE, (requisicao) =>
      (requisicao.corpo as { aceiteDosTermos?: boolean }).aceiteDosTermos ===
      true
        ? { status: 201, corpo: { token: TOKEN_NOVO }, demoraMs: 200 }
        : { status: 409, corpo: { erro: 'aceite_obrigatorio' } },
    );
    const { armazenamento } = await abrirPublico('/entrar', { fetch });
    await continuarComGoogle();
    await screen.findByText(tConcluir.titulo);
    await escolherObjetivo();
    await fireEvent.press(botaoCriarConta());
    expect(
      await screen.findByRole('button', { name: tConcluir.criando }),
    ).toBeOnTheScreen();

    expect(await pressionarVoltar()).toBe(true);

    expect(screen.getByText(tConcluir.titulo)).toBeOnTheScreen();
    expect(screen).toHavePathname('/entrar');
    expect(
      await screen.findByText('stub: editar perfil, completar=1'),
    ).toBeOnTheScreen();
    expect(armazenamento.atual()).toBe(TOKEN_NOVO);
  });

  it('sair da rota (gesto do iOS, `router.back()`) também cancela e fica em Entrar', async () => {
    const fetch = respostasDaPrimeiraEntrada();
    const { armazenamento } = await abrirPublico('/entrada', { fetch });
    await fireEvent.press(
      await screen.findByRole('button', { name: textos.entrada.jaTenhoConta }),
    );
    await continuarComGoogle();
    await screen.findByText(tConcluir.titulo);

    await act(async () => router.back());
    await assentar();

    expect(screen.queryByText(tConcluir.titulo)).toBeNull();
    expect(screen).toHavePathname('/entrar');
    expect(screen.getByLabelText(textos.entrar.senha)).toBeOnTheScreen();
    expect(pedidos(fetch, GOOGLE)).toHaveLength(1);
    expect(armazenamento.atual()).toBeNull();

    // Sem a confirmação, o voltar sai de Entrar normalmente.
    await act(async () => router.back());
    await waitFor(() => expect(screen).toHavePathname('/entrada'));
  });
});

// --- D1: foco no botão do Google ao cancelar ---

/**
 * Guarda quem recebe o foco do leitor de tela, pela API atual
 * (`sendAccessibilityEvent(elemento, 'focus')`) ou pela antiga
 * (`setAccessibilityFocus(findNodeHandle(elemento))`, com `findNodeHandle`
 * devolvendo o próprio elemento).
 */
function capturarFoco(): unknown[] {
  const focados: unknown[] = [];
  jest
    .spyOn(ReactNative, 'findNodeHandle')
    .mockImplementation((alvo) => alvo as never);
  jest
    .spyOn(ReactNative.AccessibilityInfo, 'setAccessibilityFocus')
    .mockImplementation((alvo) => {
      focados.push(alvo);
    });
  jest
    .spyOn(ReactNative.AccessibilityInfo, 'sendAccessibilityEvent')
    .mockImplementation((alvo, evento) => {
      if (evento === 'focus') {
        focados.push(alvo);
      }
    });
  return focados;
}

/** Deixa passar o atraso do foco (`useFocarQuando`). */
async function passarOAtrasoDoFoco() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ATRASO_DO_FOCO_MS);
  });
}

/** Rótulo de quem recebeu o foco (o elemento nativo leva as props). */
function rotuloDoFocado(alvo: unknown): unknown {
  const props = (alvo as { props?: Record<string, unknown> }).props ?? {};
  return props.accessibilityLabel ?? props.children;
}

describe('foco ao cancelar a "Falta pouco!" (D1)', () => {
  it.each([
    ['/entrada', 'Cancelar'],
    ['/entrar', 'Cancelar'],
    ['/cadastro', 'Cancelar'],
    ['/entrar', 'voltar do sistema'],
  ] as const)(
    'em %s, depois de %s, o foco vai ao "Continuar com Google"; na primeira montagem, não',
    async (url, como) => {
      const focados = capturarFoco();
      const pressionarVoltar = capturarVoltarDoSistema();
      await abrirPublico(url, { fetch: respostasDaPrimeiraEntrada() });
      await screen.findByRole('button', { name: tGoogle.continuar });
      await passarOAtrasoDoFoco();
      expect(focados.map(rotuloDoFocado)).not.toContain(tGoogle.continuar);

      await continuarComGoogle();
      await screen.findByText(tConcluir.titulo);
      focados.length = 0;
      if (como === 'Cancelar') {
        await fireEvent.press(
          screen.getByRole('button', { name: tConcluir.cancelar }),
        );
      } else {
        await pressionarVoltar();
      }

      await screen.findByRole('button', { name: tGoogle.continuar });
      await passarOAtrasoDoFoco();
      // Uma vez só, e no botão do Google.
      expect(focados.map(rotuloDoFocado)).toEqual([tGoogle.continuar]);
    },
  );

  it('depois de um erro (não de um cancelamento), o foco não vai ao botão', async () => {
    const focados = capturarFoco();
    const fetch = criarFetchFalso().responder(GOOGLE, [
      { status: 409, corpo: { erro: 'aceite_obrigatorio' } },
      { status: 403, corpo: { erro: 'email_nao_verificado' } },
    ]);
    await abrirPublico('/entrar', { fetch });
    await continuarComGoogle();
    await screen.findByText(tConcluir.titulo);
    await escolherObjetivo();
    focados.length = 0;
    await fireEvent.press(botaoCriarConta());

    expect(
      await screen.findByText(textos.erros.email_nao_verificado),
    ).toBeOnTheScreen();
    await passarOAtrasoDoFoco();
    expect(focados.map(rotuloDoFocado)).not.toContain(tGoogle.continuar);
  });
});

// --- CA102: e-mail já cadastrado com senha ---

describe('e-mail com senha (CA102)', () => {
  it('409 email_em_uso explica que a conta usa senha e não cria nada', async () => {
    const fetch = criarFetchFalso().responder(GOOGLE, {
      status: 409,
      corpo: { erro: 'email_em_uso' },
    });
    const { armazenamento } = await abrirPublico('/entrar', { fetch });

    await continuarComGoogle();

    expect(
      await screen.findByText(textos.erros.email_com_senha),
    ).toBeOnTheScreen();
    expect(screen.queryByText(tConcluir.titulo)).toBeNull();
    expect(screen).toHavePathname('/entrar');
    expect(armazenamento.atual()).toBeNull();
    // O formulário de e-mail continua lá para entrar com a senha.
    expect(screen.getByLabelText(textos.entrar.senha)).toBeOnTheScreen();
  });
});

// --- CA103: excluir e exportar na sessão Google ---

describe('Excluir conta com Google (CA103)', () => {
  function botaoExcluir() {
    return screen.getByRole('button', { name: tExcluir.excluir });
  }

  async function confirmarComGoogle() {
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.confirmar }),
    );
    expect(
      await screen.findByText(
        tConfirmacao.confirmado(EMAIL_DO_GOOGLE_DE_TESTE),
      ),
    ).toBeOnTheScreen();
    await semIdTokenNaTela();
  }

  it('sem campo de senha; confirma com Google e exclui com o ID token', async () => {
    const fetch = criarFetchFalso().responder(EXCLUSAO, { status: 204 });
    const { armazenamento } = await abrirConta('/perfil/excluir', fetch);

    expect(await screen.findByText(tConfirmacao.titulo)).toBeOnTheScreen();
    expect(screen.queryByLabelText(tExcluir.senha)).toBeNull();
    expect(botaoExcluir()).toBeDisabled();

    await confirmarComGoogle();
    expect(botaoExcluir()).toBeEnabled();
    await fireEvent.press(botaoExcluir());
    expect(pedidos(fetch, EXCLUSAO)).toHaveLength(0);
    await fireEvent.press(
      screen.getByRole('button', { name: tExcluir.dialogoConfirmar }),
    );

    expect(
      await screen.findByText(textos.erros.conta_excluida),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname('/entrar');
    expect(pedidos(fetch, EXCLUSAO)).toHaveLength(1);
    expect(pedidos(fetch, EXCLUSAO)[0]?.corpo).toEqual({
      idTokenGoogle: ID_TOKEN_DE_TESTE,
    });
    expect(armazenamento.atual()).toBeNull();
  });

  it('403 google_nao_confere: aviso no bloco do Google e a sessão fica', async () => {
    const fetch = criarFetchFalso().responder(EXCLUSAO, {
      status: 403,
      corpo: { erro: 'google_nao_confere' },
    });
    const { armazenamento } = await abrirConta('/perfil/excluir', fetch);

    await confirmarComGoogle();
    await fireEvent.press(botaoExcluir());
    await fireEvent.press(
      screen.getByRole('button', { name: tExcluir.dialogoConfirmar }),
    );

    expect(
      await screen.findByText(textos.erros.google_nao_confere),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname('/perfil/excluir');
    expect(armazenamento.atual()).toBe(TOKEN_DE_TESTE);
    // O ID token valeu para um pedido só: é preciso confirmar de novo.
    expect(
      screen.getByRole('button', { name: tGoogle.confirmar }),
    ).toBeEnabled();
    expect(botaoExcluir()).toBeDisabled();
  });

  it('cancelar a escolha de conta volta a pendente, sem erro', async () => {
    const loginGoogle = criarLoginGoogleFalso();
    loginGoogle.responder({ tipo: 'cancelado' });
    const fetch = criarFetchFalso();
    await abrirConta('/perfil/excluir', fetch, loginGoogle);

    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.confirmar }),
    );
    await assentar();

    expect(
      screen.getByRole('button', { name: tGoogle.confirmar }),
    ).toBeEnabled();
    expect(botaoExcluir()).toBeDisabled();
    expect(pedidos(fetch, EXCLUSAO)).toHaveLength(0);
  });

  it('sem o Google no aparelho: aviso de indisponível e nada a enviar (CA106)', async () => {
    const fetch = criarFetchFalso();
    await abrirConta(
      '/perfil/excluir',
      fetch,
      criarLoginGoogleFalso({ disponivel: false }),
    );

    expect(
      await screen.findByText(tConfirmacao.indisponivel),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: tGoogle.confirmar }),
    ).toBeNull();
    expect(screen.queryByLabelText(tExcluir.senha)).toBeNull();
    expect(botaoExcluir()).toBeDisabled();
  });
});

describe('Exportar dados com Google (CA103)', () => {
  it('confirma com Google, exporta com o ID token e pede nova confirmação', async () => {
    const fetch = criarFetchFalso().responder(EXPORTACAO, {
      corpo: DADOS_EXPORTADOS,
    });
    const { loginGoogle } = await abrirConta('/perfil/exportar', fetch);

    expect(screen.queryByLabelText(tExportar.senha)).toBeNull();
    expect(
      await screen.findByRole('button', { name: tExportar.gerar }),
    ).toBeDisabled();

    await fireEvent.press(
      screen.getByRole('button', { name: tGoogle.confirmar }),
    );
    await screen.findByText(tConfirmacao.confirmado(EMAIL_DO_GOOGLE_DE_TESTE));
    await semIdTokenNaTela();
    await fireEvent.press(
      screen.getByRole('button', { name: tExportar.gerar }),
    );

    expect(await screen.findByText(tExportar.gerado)).toBeOnTheScreen();
    expect(pedidos(fetch, EXPORTACAO)).toHaveLength(1);
    expect(pedidos(fetch, EXPORTACAO)[0]?.corpo).toEqual({
      idTokenGoogle: ID_TOKEN_DE_TESTE,
    });
    expect(compartilhar).toHaveBeenCalledTimes(1);
    // Gerar de novo pede outra confirmação com Google.
    expect(
      screen.getByRole('button', { name: tExportar.gerarDeNovo }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: tGoogle.confirmar }),
    ).toBeEnabled();
    expect(loginGoogle.chamadas()).toBe(1);
  });

  it('403 google_nao_confere: aviso no bloco do Google, sem compartilhar', async () => {
    const fetch = criarFetchFalso().responder(EXPORTACAO, {
      status: 403,
      corpo: { erro: 'google_nao_confere' },
    });
    const { armazenamento } = await abrirConta('/perfil/exportar', fetch);

    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.confirmar }),
    );
    await screen.findByText(tConfirmacao.confirmado(EMAIL_DO_GOOGLE_DE_TESTE));
    await semIdTokenNaTela();
    await fireEvent.press(
      screen.getByRole('button', { name: tExportar.gerar }),
    );

    expect(
      await screen.findByText(textos.erros.google_nao_confere),
    ).toBeOnTheScreen();
    expect(compartilhar).not.toHaveBeenCalled();
    expect(armazenamento.atual()).toBe(TOKEN_DE_TESTE);
  });

  it('sem o Google no aparelho: aviso de indisponível (CA106)', async () => {
    await abrirConta(
      '/perfil/exportar',
      criarFetchFalso(),
      criarLoginGoogleFalso({ disponivel: false }),
    );

    expect(
      await screen.findByText(tConfirmacao.indisponivel),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: tExportar.gerar }),
    ).toBeDisabled();
  });
});
