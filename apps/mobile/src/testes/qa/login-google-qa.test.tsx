/**
 * QA do login com Google no app (plano `login-google`, CA99–CA106, CA109):
 * bordas que os testes de rota do dev não cobrem. Toque duplo, sem conexão,
 * envio por e-mail em andamento, erros da API e do SDK, cancelar e tentar de
 * novo, o método da sessão depois de sair, e o ID token fora do secure-store,
 * da URL, dos cabeçalhos e da árvore (CA104). O SDK nativo nunca roda: a
 * porta é o fake `criarLoginGoogleFalso`.
 */
import { onlineManager } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';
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
} from '../rotas/apoio';
import { textosEPropriedades, vigiarConsole } from './apoio-qa';

vigiarConsole();

const GOOGLE = 'POST /sessoes/google';
const TOKEN_NOVO = 'token-da-sessao-google-qa';
const tGoogle = textos.acessoGoogle;
const tConcluir = textos.concluirCadastroGoogle;

let sessaoVista: Sessao | undefined;

function StubInicio() {
  sessaoVista = useSessao();
  return <Text>stub: início</Text>;
}

function StubEditarPerfil() {
  return <Text>stub: editar perfil</Text>;
}

const ROTAS: MapaDeRotas = {
  '(app)/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(app)/index': StubInicio,
  '(app)/perfil/editar': StubEditarPerfil,
};

let abertas: RotasRenderizadas | null = null;

beforeEach(() => {
  sessaoVista = undefined;
  abertas = null;
});

afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
});

async function abrir(
  url: string,
  {
    fetch = criarFetchFalso(),
    loginGoogle = criarLoginGoogleFalso(),
  }: { fetch?: FetchFalso; loginGoogle?: LoginGoogleFalso } = {},
): Promise<RotasRenderizadas> {
  abertas = await renderizarRotas(ROTAS, {
    initialUrl: url,
    fetch,
    loginGoogle,
  });
  return abertas;
}

function pedidosGoogle(fetch: FetchFalso) {
  return fetch.requisicoes.filter(
    (r) => r.metodo === 'POST' && r.caminho === '/sessoes/google',
  );
}

async function assentar(ms = 50) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

function botaoGoogle() {
  return screen.getByRole('button', { name: tGoogle.continuar });
}

/** CA104: o ID token em nenhum lugar fora do corpo do POST que o leva. */
function semIdTokenForaDoCorpo(rotas: RotasRenderizadas) {
  const { armazenamento, fetch, queryClient } = rotas;
  for (const guardado of [
    armazenamento.atual(),
    armazenamento.contaAtual(),
    armazenamento.metodoAtual(),
  ]) {
    expect(String(guardado)).not.toContain(ID_TOKEN_DE_TESTE);
  }
  for (const r of fetch.requisicoes) {
    expect(r.url).not.toContain(ID_TOKEN_DE_TESTE);
    expect(JSON.stringify(r.cabecalhos)).not.toContain(ID_TOKEN_DE_TESTE);
  }
  expect(rotas.getPathnameWithParams()).not.toContain(ID_TOKEN_DE_TESTE);
  const caches = JSON.stringify([
    queryClient
      .getQueryCache()
      .getAll()
      .map((q) => q.state),
    queryClient
      .getMutationCache()
      .getAll()
      .map((m) => m.state),
  ]);
  expect(caches).not.toContain(ID_TOKEN_DE_TESTE);
}

describe('CA99 — toque duplo e repetição', () => {
  it('dois toques rápidos em "Continuar com Google" abrem a escolha de conta uma vez só e mandam um POST', async () => {
    const loginGoogle = criarLoginGoogleFalso();
    const escolha = loginGoogle.adiar();
    const fetch = criarFetchFalso().responder(GOOGLE, {
      corpo: { token: TOKEN_NOVO },
    });
    await abrir('/entrada', { fetch, loginGoogle });

    const botao = await screen.findByRole('button', {
      name: tGoogle.continuar,
    });
    await fireEvent.press(botao);
    await fireEvent.press(botao);
    await act(async () => {
      escolha.resolver(sucessoDoGoogle());
    });

    expect(await screen.findByText('stub: início')).toBeOnTheScreen();
    expect(loginGoogle.chamadas()).toBe(1);
    expect(pedidosGoogle(fetch)).toHaveLength(1);
  });

  it('com a API respondendo ("Entrando…"), o botão fica inativo e outro toque não manda outro POST', async () => {
    const fetch = criarFetchFalso().responder(GOOGLE, {
      corpo: { token: TOKEN_NOVO },
      demoraMs: 1000,
    });
    const rotas = await abrir('/entrar', { fetch });

    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await assentar();
    const entrando = await screen.findByRole('button', {
      name: tGoogle.entrando,
    });
    expect(entrando).toBeDisabled();
    await fireEvent.press(entrando);
    await assentar(1100);

    expect(await screen.findByText('stub: início')).toBeOnTheScreen();
    expect(rotas.loginGoogle.chamadas()).toBe(1);
    expect(pedidosGoogle(fetch)).toHaveLength(1);
  });

  it('cancelar a escolha e tentar de novo entra na segunda vez', async () => {
    const loginGoogle = criarLoginGoogleFalso();
    loginGoogle.responder({ tipo: 'cancelado' });
    const fetch = criarFetchFalso().responder(GOOGLE, {
      corpo: { token: TOKEN_NOVO },
    });
    const rotas = await abrir('/cadastro', { fetch, loginGoogle });

    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await assentar();
    expect(pedidosGoogle(fetch)).toHaveLength(0);
    // Cancelar não mostra erro nenhum.
    expect(screen.queryByRole('alert')).toBeNull();

    await fireEvent.press(botaoGoogle());

    expect(await screen.findByText('stub: início')).toBeOnTheScreen();
    expect(loginGoogle.chamadas()).toBe(2);
    expect(rotas.armazenamento.atual()).toBe(TOKEN_NOVO);
  });

  it('um erro some quando a pessoa tenta de novo e entra', async () => {
    const fetch = criarFetchFalso().responder(GOOGLE, [
      { status: 503, corpo: { erro: 'google_indisponivel' } },
      { corpo: { token: TOKEN_NOVO } },
    ]);
    await abrir('/entrar', { fetch });

    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    expect(
      await screen.findByText(textos.erros.google_indisponivel),
    ).toBeOnTheScreen();

    await fireEvent.press(botaoGoogle());

    expect(await screen.findByText('stub: início')).toBeOnTheScreen();
    expect(pedidosGoogle(fetch)).toHaveLength(2);
  });
});

describe('CA99/CA106 — sem conexão e envio por e-mail em andamento', () => {
  it.each(['/entrada', '/entrar', '/cadastro'])(
    'em %s, sem conexão: botão inativo com o motivo e o toque não abre a escolha de conta',
    async (url) => {
      const rotas = await abrir(url);
      await screen.findByRole('button', { name: tGoogle.continuar });

      await act(async () => onlineManager.setOnline(false));

      expect(botaoGoogle()).toBeDisabled();
      expect(screen.getByText(tGoogle.semConexaoMotivo)).toBeOnTheScreen();
      await fireEvent.press(botaoGoogle());
      await assentar();
      expect(rotas.loginGoogle.chamadas()).toBe(0);
      expect(rotas.fetch.requisicoes).toHaveLength(0);
    },
  );

  it('na tela "Falta pouco!", sem conexão, "Criar conta" fica inativo com o motivo e nada é enviado', async () => {
    const fetch = criarFetchFalso().responder(GOOGLE, (r) =>
      (r.corpo as { aceiteDosTermos?: boolean }).aceiteDosTermos === true
        ? { status: 201, corpo: { token: TOKEN_NOVO } }
        : { status: 409, corpo: { erro: 'aceite_obrigatorio' } },
    );
    const rotas = await abrir('/entrada', { fetch });
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await screen.findByText(tConcluir.titulo);
    await fireEvent.press(
      screen.getByRole('radio', { name: textos.cadastro.querTrampar }),
    );

    await act(async () => onlineManager.setOnline(false));

    const criar = screen.getByRole('button', { name: tConcluir.criarConta });
    expect(criar).toBeDisabled();
    expect(screen.getByText(tConcluir.semConexaoMotivo)).toBeOnTheScreen();
    await fireEvent.press(criar);
    await assentar();
    expect(pedidosGoogle(fetch)).toHaveLength(1);
    expect(rotas.armazenamento.atual()).toBeNull();
  });

  it('com o envio por e-mail em andamento, o botão do Google fica inativo', async () => {
    const fetch = criarFetchFalso().responder('POST /sessoes', {
      corpo: { token: TOKEN_NOVO },
      demoraMs: 1000,
    });
    const rotas = await abrir('/entrar', { fetch });
    await screen.findByRole('button', { name: tGoogle.continuar });
    await fireEvent.changeText(
      screen.getByLabelText(textos.entrar.email),
      'pessoa@exemplo.com',
    );
    await fireEvent.changeText(
      screen.getByLabelText(textos.entrar.senha),
      'senha-qualquer-1',
    );

    await fireEvent.press(
      screen.getByRole('button', { name: textos.entrar.entrar }),
    );
    await assentar();

    expect(botaoGoogle()).toBeDisabled();
    await fireEvent.press(botaoGoogle());
    await assentar(1100);
    expect(rotas.loginGoogle.chamadas()).toBe(0);
    expect(await screen.findByText('stub: início')).toBeOnTheScreen();
  });
});

describe('erros da API e do SDK nas telas públicas', () => {
  it.each([
    [
      '429',
      { status: 429, corpo: { erro: 'muitas_requisicoes' } },
      'muitas_tentativas',
    ],
    [
      '503 google_nao_configurado',
      { status: 503, corpo: { erro: 'google_nao_configurado' } },
      'google_nao_configurado',
    ],
    [
      '503 google_indisponivel',
      { status: 503, corpo: { erro: 'google_indisponivel' } },
      'google_indisponivel',
    ],
    ['500', { status: 500, corpo: { erro: 'erro_interno' } }, 'erro_servidor'],
    ['queda de rede', { falhaDeRede: true }, 'sem_conexao'],
  ] as const)(
    '%s: aviso geral, sem sessão e o botão volta',
    async (_n, resposta, chave) => {
      const fetch = criarFetchFalso().responder(GOOGLE, resposta);
      const rotas = await abrir('/entrada', { fetch });

      await fireEvent.press(
        await screen.findByRole('button', { name: tGoogle.continuar }),
      );

      expect(await screen.findByText(textos.erros[chave])).toBeOnTheScreen();
      expect(rotas.armazenamento.atual()).toBeNull();
      expect(screen.queryByText(tConcluir.titulo)).toBeNull();
      expect(botaoGoogle()).toBeEnabled();
      await waitFor(() => semIdTokenForaDoCorpo(rotas));
    },
  );

  it('sem Google Play Services: o aviso pede e-mail e senha e nada vai à API', async () => {
    const loginGoogle = criarLoginGoogleFalso();
    loginGoogle.responder({ tipo: 'sem_play_services' });
    const rotas = await abrir('/cadastro', { loginGoogle });

    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );

    expect(
      await screen.findByText(textos.erros.sem_play_services),
    ).toBeOnTheScreen();
    expect(rotas.fetch.requisicoes).toHaveLength(0);
  });

  it('409 email_em_uso na criação (corrida com um cadastro de senha) sai da confirmação com o aviso de e-mail com senha', async () => {
    const fetch = criarFetchFalso().responder(GOOGLE, [
      { status: 409, corpo: { erro: 'aceite_obrigatorio' } },
      { status: 409, corpo: { erro: 'email_em_uso' } },
    ]);
    const rotas = await abrir('/entrar', { fetch });
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await screen.findByText(tConcluir.titulo);
    await fireEvent.press(
      screen.getByRole('radio', { name: textos.cadastro.querTrampar }),
    );

    await fireEvent.press(
      screen.getByRole('button', { name: tConcluir.criarConta }),
    );

    expect(
      await screen.findByText(textos.erros.email_com_senha),
    ).toBeOnTheScreen();
    expect(screen.queryByText(tConcluir.titulo)).toBeNull();
    expect(rotas.armazenamento.atual()).toBeNull();
    await waitFor(() => semIdTokenForaDoCorpo(rotas));
  });
});

describe('CA100/CA104 — a confirmação e o ID token', () => {
  it('cancelar a confirmação e entrar de novo pede outra escolha de conta (o ID token antigo não é reusado)', async () => {
    const loginGoogle = criarLoginGoogleFalso();
    loginGoogle.responder(sucessoDoGoogle('id-token-primeiro'));
    loginGoogle.responder(sucessoDoGoogle('id-token-segundo'));
    const fetch = criarFetchFalso().responder(GOOGLE, (r) =>
      (r.corpo as { aceiteDosTermos?: boolean }).aceiteDosTermos === true
        ? { status: 201, corpo: { token: TOKEN_NOVO } }
        : { status: 409, corpo: { erro: 'aceite_obrigatorio' } },
    );
    await abrir('/entrar', { fetch, loginGoogle });

    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await screen.findByText(tConcluir.titulo);
    await fireEvent.press(
      screen.getByRole('button', { name: tConcluir.cancelar }),
    );
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await screen.findByText(tConcluir.titulo);
    await fireEvent.press(
      screen.getByRole('radio', { name: textos.cadastro.querTrampar }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: tConcluir.criarConta }),
    );

    expect(await screen.findByText('stub: editar perfil')).toBeOnTheScreen();
    expect(pedidosGoogle(fetch).map((r) => r.corpo)).toEqual([
      { idToken: 'id-token-primeiro' },
      { idToken: 'id-token-segundo' },
      { idToken: 'id-token-segundo', aceiteDosTermos: true },
    ]);
    expect(loginGoogle.chamadas()).toBe(2);
  });

  it('depois de criar a conta: o ID token não está no secure-store, na URL, nos cabeçalhos, nos caches nem na árvore', async () => {
    const fetch = criarFetchFalso().responder(GOOGLE, (r) =>
      (r.corpo as { aceiteDosTermos?: boolean }).aceiteDosTermos === true
        ? { status: 201, corpo: { token: TOKEN_NOVO } }
        : { status: 409, corpo: { erro: 'aceite_obrigatorio' } },
    );
    const rotas = await abrir('/entrada', { fetch });
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await screen.findByText(tConcluir.titulo);
    // Com a confirmação na tela, o ID token não está em nenhum texto ou
    // propriedade da árvore.
    expect(textosEPropriedades(screen.toJSON()).join('\n')).not.toContain(
      ID_TOKEN_DE_TESTE,
    );
    await fireEvent.press(
      screen.getByRole('radio', { name: textos.cadastro.querTrampar }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: tConcluir.criarConta }),
    );
    expect(await screen.findByText('stub: editar perfil')).toBeOnTheScreen();
    await assentar();

    expect(rotas.armazenamento.atual()).toBe(TOKEN_NOVO);
    expect(rotas.armazenamento.metodoAtual()).toBe('google');
    expect(rotas.armazenamento.contaAtual()).toBe(
      impressaoDaConta(EMAIL_DO_GOOGLE_DE_TESTE),
    );
    await waitFor(() => semIdTokenForaDoCorpo(rotas));
    // Só o corpo de POST /sessoes/google levou o ID token.
    const comToken = rotas.fetch.requisicoes.filter((r) =>
      JSON.stringify(r.corpo ?? null).includes(ID_TOKEN_DE_TESTE),
    );
    expect(comToken.every((r) => r.caminho === '/sessoes/google')).toBe(true);
  });
});

describe('CA109/D80 — sair depois de entrar com Google', () => {
  it('"Sair" apaga o token, a impressão e o método; a próxima sessão por senha vale "senha"', async () => {
    const fetch = criarFetchFalso()
      .responder(GOOGLE, { corpo: { token: TOKEN_NOVO } })
      .responder('DELETE /sessoes', { status: 204 })
      .responder('POST /sessoes', { corpo: { token: 'token-da-senha' } });
    const rotas = await abrir('/entrada', { fetch });
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await screen.findByText('stub: início');
    expect(sessaoVista?.metodo()).toBe('google');

    await act(async () => {
      await sessaoVista?.sair();
    });
    await assentar();

    expect(rotas.armazenamento.atual()).toBeNull();
    expect(rotas.armazenamento.contaAtual()).toBeNull();
    expect(rotas.armazenamento.metodoAtual()).toBeNull();
    expect(sessaoVista?.metodo()).toBe('senha');

    // Entrar de novo, agora com senha, no mesmo aparelho.
    await act(async () => {
      await sessaoVista?.entrar('token-da-senha', 'outra@exemplo.com');
    });
    expect(rotas.armazenamento.metodoAtual()).toBeNull();
    expect(sessaoVista?.metodo()).toBe('senha');
  });

  it('o Google de novo depois de sair abre a escolha de conta outra vez (nada fica guardado do Google)', async () => {
    const fetch = criarFetchFalso()
      .responder(GOOGLE, { corpo: { token: TOKEN_NOVO } })
      .responder('DELETE /sessoes', { status: 204 });
    const rotas = await abrir('/entrada', { fetch });
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await screen.findByText('stub: início');

    await act(async () => {
      await sessaoVista?.sair();
    });
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );

    expect(await screen.findByText('stub: início')).toBeOnTheScreen();
    expect(rotas.loginGoogle.chamadas()).toBe(2);
    expect(pedidosGoogle(fetch)).toHaveLength(2);
  });
});

describe('CA100 — voltar (botão do sistema) na tela "Falta pouco!"', () => {
  it('cancela e fica em Entrar, sem criar a conta; o Google de novo pede outra escolha de conta e recomeça', async () => {
    const loginGoogle = criarLoginGoogleFalso();
    loginGoogle.responder(sucessoDoGoogle('id-token-abandonado'));
    const fetch = criarFetchFalso().responder(GOOGLE, {
      status: 409,
      corpo: { erro: 'aceite_obrigatorio' },
    });
    const rotas = await abrir('/entrada', { fetch, loginGoogle });
    await fireEvent.press(
      await screen.findByRole('button', { name: textos.entrada.jaTenhoConta }),
    );
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    await screen.findByText(tConcluir.titulo);
    expect(screen).toHavePathname('/entrar');

    await act(async () => router.back());
    await assentar();

    // O voltar com a confirmação aberta cancela e fica em Entrar, a tela de
    // origem (R2/D2/Q1: `usePreventRemove` e `BackHandler` em
    // `estado/acesso-com-google.ts`), sem criar a conta nem reusar o ID token.
    expect(screen.queryByText(tConcluir.titulo)).toBeNull();
    expect(screen).toHavePathname('/entrar');
    expect(screen.getByLabelText(textos.entrar.senha)).toBeOnTheScreen();
    expect(rotas.armazenamento.atual()).toBeNull();
    await fireEvent.press(
      await screen.findByRole('button', { name: tGoogle.continuar }),
    );
    expect(await screen.findByText(tConcluir.titulo)).toBeOnTheScreen();
    expect(screen).toHavePathname('/entrar');
    expect(loginGoogle.chamadas()).toBe(2);
    // Nenhum pedido levou o aceite, e o token abandonado não voltou a ser usado.
    expect(pedidosGoogle(fetch).map((r) => r.corpo)).toEqual([
      { idToken: 'id-token-abandonado' },
      { idToken: ID_TOKEN_DE_TESTE },
    ]);
  });
});
