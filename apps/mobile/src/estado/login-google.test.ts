import { renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import type { ConfigDoGoogle } from '../api/config';
import {
  criarLoginGoogleFalso,
  ID_TOKEN_DE_TESTE,
} from '../testes/login-google-falso';
import {
  criarLoginGoogleNativo,
  type DependenciasDoLoginNativo,
  LOGIN_GOOGLE_INDISPONIVEL,
  LoginGoogleProvider,
  NOME_DO_MODULO_NATIVO,
  type PacoteDoGoogle,
  useLoginGoogle,
} from './login-google';

// Valores fictícios.
const WEB = '123456789012-web.apps.googleusercontent.com';
const IOS = '123456789012-ios.apps.googleusercontent.com';
const ID_TOKEN = 'id-token-sentinela';
const EMAIL = 'conta.sentinela@exemplo.com';
const CANCELADO = 'CODIGO_CANCELADO';
const SEM_PLAY = 'CODIGO_SEM_PLAY';

/** Pacote do Google falso, com as funções simuladas expostas. */
function pacoteFalso() {
  const GoogleSignin = {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(
      async (): ReturnType<PacoteDoGoogle['GoogleSignin']['signIn']> => ({
        type: 'success',
        data: { idToken: ID_TOKEN, user: { email: EMAIL } },
      }),
    ),
    signOut: jest.fn(async () => null),
  };
  const pacote: PacoteDoGoogle = {
    GoogleSignin,
    statusCodes: {
      SIGN_IN_CANCELLED: CANCELADO,
      PLAY_SERVICES_NOT_AVAILABLE: SEM_PLAY,
    },
  };
  return { pacote, ...GoogleSignin };
}

function dependencias(
  sobrepor: Partial<DependenciasDoLoginNativo> = {},
  falso = pacoteFalso(),
) {
  const carregarPacote = jest.fn(() => falso.pacote);
  const temModuloNativo = jest.fn(() => true);
  const config: ConfigDoGoogle = { webClientId: WEB };
  return {
    falso,
    carregarPacote,
    temModuloNativo,
    deps: {
      config,
      ambiente: 'bare',
      temModuloNativo,
      carregarPacote,
      ...sobrepor,
    } satisfies DependenciasDoLoginNativo,
  };
}

function erroComCodigo(code: string): Error {
  return Object.assign(new Error(`falha nativa de ${EMAIL}`), { code });
}

describe('criarLoginGoogleNativo: disponível (CA106)', () => {
  it('com configuração, fora do Expo Go e com o módulo nativo: disponível', () => {
    for (const ambiente of ['bare', 'standalone']) {
      const { deps } = dependencias({ ambiente });
      expect(criarLoginGoogleNativo(deps).disponivel()).toBe(true);
    }
  });

  it('sem configuração: indisponível, sem carregar o pacote', () => {
    const { deps, carregarPacote } = dependencias({ config: null });
    expect(criarLoginGoogleNativo(deps).disponivel()).toBe(false);
    expect(carregarPacote).not.toHaveBeenCalled();
  });

  it.each(['storeClient', undefined, null, '', 'outro', 1])(
    'ambiente %j (Expo Go ou desconhecido): indisponível, sem carregar o pacote (falha fechada)',
    (ambiente) => {
      const { deps, carregarPacote, temModuloNativo } = dependencias({
        ambiente,
      });
      expect(criarLoginGoogleNativo(deps).disponivel()).toBe(false);
      expect(carregarPacote).not.toHaveBeenCalled();
      expect(temModuloNativo).not.toHaveBeenCalled();
    },
  );

  it('sem o módulo nativo (ou se conferir lança): indisponível, sem carregar o pacote', () => {
    for (const temModuloNativo of [
      () => false,
      () => {
        throw new Error('registro nativo ilegível');
      },
    ]) {
      const { deps, carregarPacote } = dependencias({ temModuloNativo });
      expect(criarLoginGoogleNativo(deps).disponivel()).toBe(false);
      expect(carregarPacote).not.toHaveBeenCalled();
    }
  });

  it('se o pacote lança ao carregar ou vem sem a API: indisponível', () => {
    const lanca = dependencias({
      carregarPacote: () => {
        throw new Error('Invariant Violation: RNGoogleSignin');
      },
    });
    expect(criarLoginGoogleNativo(lanca.deps).disponivel()).toBe(false);

    const vazio = dependencias({
      carregarPacote: () => ({}) as unknown as PacoteDoGoogle,
    });
    expect(criarLoginGoogleNativo(vazio.deps).disponivel()).toBe(false);
  });

  it('calcula uma vez: o pacote é carregado uma vez só', () => {
    const { deps, carregarPacote } = dependencias();
    const login = criarLoginGoogleNativo(deps);
    login.disponivel();
    login.disponivel();
    expect(carregarPacote).toHaveBeenCalledTimes(1);
  });

  it('indisponível: obterIdToken devolve falha sem chamar o SDK', async () => {
    const { deps, falso } = dependencias({ ambiente: 'storeClient' });
    await expect(criarLoginGoogleNativo(deps).obterIdToken()).resolves.toEqual({
      tipo: 'falha',
    });
    expect(falso.signIn).not.toHaveBeenCalled();
  });

  it('no jest, as dependências reais dão indisponível (sem configuração nem módulo nativo)', () => {
    expect(criarLoginGoogleNativo().disponivel()).toBe(false);
  });

  it('o nome do módulo nativo é o do pacote', () => {
    expect(NOME_DO_MODULO_NATIVO).toBe('RNGoogleSignin');
  });
});

describe('criarLoginGoogleNativo: obterIdToken', () => {
  it('configura uma vez com o ID Web, confere o Play e devolve o ID token e o e-mail', async () => {
    const { deps, falso } = dependencias();
    const login = criarLoginGoogleNativo(deps);

    await expect(login.obterIdToken()).resolves.toEqual({
      tipo: 'sucesso',
      idToken: ID_TOKEN,
      email: EMAIL,
    });
    await login.obterIdToken();

    expect(falso.configure).toHaveBeenCalledTimes(1);
    expect(falso.configure).toHaveBeenCalledWith({ webClientId: WEB });
    expect(falso.hasPlayServices).toHaveBeenCalledWith({
      showPlayServicesUpdateDialog: true,
    });
    expect(falso.signIn).toHaveBeenCalledTimes(2);
  });

  it('no iOS, configura também o ID iOS', async () => {
    const { deps, falso } = dependencias({
      config: { webClientId: WEB, iosClientId: IOS },
    });
    await criarLoginGoogleNativo(deps).obterIdToken();
    expect(falso.configure).toHaveBeenCalledWith({
      webClientId: WEB,
      iosClientId: IOS,
    });
  });

  it('chama signOut logo depois do signIn, sem esperar (CA109)', async () => {
    const { deps, falso } = dependencias();
    // signOut que nunca termina: o resultado sai mesmo assim.
    falso.signOut.mockImplementation(() => new Promise(() => undefined));

    const resultado = await criarLoginGoogleNativo(deps).obterIdToken();

    expect(resultado.tipo).toBe('sucesso');
    expect(falso.signOut).toHaveBeenCalledTimes(1);
    expect(falso.signOut.mock.invocationCallOrder[0]).toBeGreaterThan(
      falso.signIn.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
    );
  });

  it('signOut que rejeita ou lança não muda o resultado', async () => {
    const rejeita = dependencias();
    rejeita.falso.signOut.mockRejectedValue(new Error('falha ao sair'));
    await expect(
      criarLoginGoogleNativo(rejeita.deps).obterIdToken(),
    ).resolves.toMatchObject({ tipo: 'sucesso' });

    const lanca = dependencias();
    lanca.falso.signOut.mockImplementation(() => {
      throw new Error('falha ao sair');
    });
    await expect(
      criarLoginGoogleNativo(lanca.deps).obterIdToken(),
    ).resolves.toMatchObject({ tipo: 'sucesso' });
  });

  it('a pessoa cancela a escolha: cancelado (resposta ou erro do SDK), sem signOut', async () => {
    const resposta = dependencias();
    resposta.falso.signIn.mockResolvedValue({ type: 'cancelled', data: null });
    await expect(
      criarLoginGoogleNativo(resposta.deps).obterIdToken(),
    ).resolves.toEqual({ tipo: 'cancelado' });
    expect(resposta.falso.signOut).not.toHaveBeenCalled();

    const erro = dependencias();
    erro.falso.signIn.mockRejectedValue(erroComCodigo(CANCELADO));
    await expect(
      criarLoginGoogleNativo(erro.deps).obterIdToken(),
    ).resolves.toEqual({ tipo: 'cancelado' });
  });

  it('sem Google Play Services: sem_play_services (false ou erro), sem abrir a escolha', async () => {
    const falso = dependencias();
    falso.falso.hasPlayServices.mockResolvedValue(false);
    await expect(
      criarLoginGoogleNativo(falso.deps).obterIdToken(),
    ).resolves.toEqual({ tipo: 'sem_play_services' });
    expect(falso.falso.signIn).not.toHaveBeenCalled();

    const erro = dependencias();
    erro.falso.hasPlayServices.mockRejectedValue(erroComCodigo(SEM_PLAY));
    await expect(
      criarLoginGoogleNativo(erro.deps).obterIdToken(),
    ).resolves.toEqual({ tipo: 'sem_play_services' });
    expect(erro.falso.signIn).not.toHaveBeenCalled();
  });

  it.each([
    [
      'signIn rejeita com outro código',
      (f: ReturnType<typeof pacoteFalso>) => {
        f.signIn.mockRejectedValue(erroComCodigo('IN_PROGRESS'));
      },
    ],
    [
      'signIn rejeita sem código',
      (f: ReturnType<typeof pacoteFalso>) => {
        f.signIn.mockRejectedValue(new Error(`falha com ${ID_TOKEN}`));
      },
    ],
    [
      'signIn rejeita com valor que não é erro',
      (f: ReturnType<typeof pacoteFalso>) => {
        f.signIn.mockRejectedValue(EMAIL);
      },
    ],
    [
      'configure lança',
      (f: ReturnType<typeof pacoteFalso>) => {
        f.configure.mockImplementation(() => {
          throw new Error('configuração recusada');
        });
      },
    ],
    [
      'sem ID token',
      (f: ReturnType<typeof pacoteFalso>) => {
        f.signIn.mockResolvedValue({
          type: 'success',
          data: { idToken: null, user: { email: EMAIL } },
        });
      },
    ],
    [
      'ID token vazio',
      (f: ReturnType<typeof pacoteFalso>) => {
        f.signIn.mockResolvedValue({
          type: 'success',
          data: { idToken: '', user: { email: EMAIL } },
        });
      },
    ],
    [
      'sem e-mail',
      (f: ReturnType<typeof pacoteFalso>) => {
        f.signIn.mockResolvedValue({
          type: 'success',
          data: { idToken: ID_TOKEN, user: { email: ' ' } },
        });
      },
    ],
  ])('%s: falha, sem detalhe do erro', async (_caso, preparar) => {
    const { deps, falso } = dependencias();
    preparar(falso);

    const resultado = await criarLoginGoogleNativo(deps).obterIdToken();

    expect(resultado).toEqual({ tipo: 'falha' });
    expect(JSON.stringify(resultado)).not.toContain('sentinela');
  });

  it('configure que falhou é tentado de novo na próxima vez', async () => {
    const { deps, falso } = dependencias();
    falso.configure.mockImplementationOnce(() => {
      throw new Error('configuração recusada');
    });
    const login = criarLoginGoogleNativo(deps);

    await expect(login.obterIdToken()).resolves.toEqual({ tipo: 'falha' });
    await expect(login.obterIdToken()).resolves.toMatchObject({
      tipo: 'sucesso',
    });
    expect(falso.configure).toHaveBeenCalledTimes(2);
  });
});

describe('LoginGoogleProvider e useLoginGoogle', () => {
  it('fora do provedor, o login fica indisponível (falha fechada)', async () => {
    const { result } = await renderHook(() => useLoginGoogle());
    expect(result.current).toBe(LOGIN_GOOGLE_INDISPONIVEL);
    expect(result.current.disponivel()).toBe(false);
    await expect(result.current.obterIdToken()).resolves.toEqual({
      tipo: 'falha',
    });
  });

  it('dentro do provedor, entrega a porta recebida', async () => {
    const google = criarLoginGoogleFalso();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(LoginGoogleProvider, { loginGoogle: google, children });
    const { result } = await renderHook(() => useLoginGoogle(), { wrapper });
    expect(result.current).toBe(google);
  });
});

describe('fake do login com Google (CA105)', () => {
  it('devolve o padrão, a fila e as escolhas adiadas, e conta as chamadas', async () => {
    const google = criarLoginGoogleFalso();
    expect(google.disponivel()).toBe(true);
    await expect(google.obterIdToken()).resolves.toMatchObject({
      tipo: 'sucesso',
      idToken: ID_TOKEN_DE_TESTE,
    });

    google.responder({ tipo: 'cancelado' });
    await expect(google.obterIdToken()).resolves.toEqual({ tipo: 'cancelado' });

    const pendente = google.adiar();
    const promessa = google.obterIdToken();
    pendente.resolver({ tipo: 'sem_play_services' });
    await expect(promessa).resolves.toEqual({ tipo: 'sem_play_services' });
    expect(google.chamadas()).toBe(3);
  });

  it('indisponível, devolve falha sem consumir a fila', async () => {
    const google = criarLoginGoogleFalso({ disponivel: false });
    google.responder({ tipo: 'cancelado' });
    expect(google.disponivel()).toBe(false);
    await expect(google.obterIdToken()).resolves.toEqual({ tipo: 'falha' });
    google.definirDisponivel(true);
    await expect(google.obterIdToken()).resolves.toEqual({ tipo: 'cancelado' });
  });

  it('o pacote nativo está mockado no setup-jest para lançar se usado', () => {
    const pacote = require('@react-native-google-signin/google-signin') as {
      GoogleSignin: unknown;
      statusCodes: unknown;
    };
    expect(() => pacote.GoogleSignin).toThrow(/usado em teste/);
    expect(() => pacote.statusCodes).toThrow(/login-google-falso/);
  });
});
