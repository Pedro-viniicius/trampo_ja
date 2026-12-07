import {
  notifyManager,
  onlineManager,
  QueryClient,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { ErroDaApi, ErroDeRede } from '../../api/erros';
import { criarFetchFalso, type FetchFalso } from '../../testes/fetch-falso';
import {
  criarLoginGoogleFalso,
  type LoginGoogleFalso,
  sucessoDoGoogle,
} from '../../testes/login-google-falso';
import {
  criarProvedores as criarProvedoresBase,
  type OpcoesDosProvedores,
} from '../../testes/renderizar';
import {
  type ArmazenamentoEmMemoria,
  criarArmazenamentoEmMemoria,
} from '../armazenamento-token';
import { chaveDoErro } from '../erros';
import { impressaoDaConta, useSessao } from '../sessao';
import { chaves } from './chaves';
import {
  type ResultadoDaExportacao,
  type ResultadoDoEntrarComGoogle,
  useCadastrar,
  useConfirmarComGoogle,
  useEntrar,
  useEntrarComGoogle,
  useExcluirConta,
  useExportarDados,
  useSair,
} from './conta';

// Disco falso: uri -> conteúdo. `mock*` pode ser lido dentro do `jest.mock`.
const mockDisco = new Map<string, string>();

jest.mock('expo-file-system', () => {
  class File {
    readonly uri: string;
    constructor(diretorio: { readonly uri: string }, nome: string) {
      this.uri = `${diretorio.uri}${nome}`;
    }
    get exists(): boolean {
      return mockDisco.has(this.uri);
    }
    /** No SDK 58 `write` é assíncrono: o código usa `writeSync` (CA7). */
    write(): never {
      throw new Error('write assíncrono: use writeSync');
    }
    writeSync(conteudo: string): void {
      mockDisco.set(this.uri, conteudo);
    }
    delete(): void {
      mockDisco.delete(this.uri);
    }
  }
  return { File, Paths: { cache: { uri: 'file:///cache/' } } };
});

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

const disponivel = jest.mocked(Sharing.isAvailableAsync);
const compartilhar = jest.mocked(Sharing.shareAsync);

const TOKEN = 'token-da-sessao-123';
const TOKEN_NOVO = 'token-novo-456';
const SENHA = 'senha-sentinela-9d2c';
const SENTINELA_DO_JSON = 'mensagem-sentinela-4b1e';
const EXPORTACAO = {
  formato: 'trampo-ja.exportacao.v1',
  conta: { id: 'c1', email: 'maria@exemplo.com' },
  conversas: [{ id: 'v1', minhasMensagens: [{ texto: SENTINELA_DO_JSON }] }],
};
const PERFIL = { nome: 'Maria Silva', cidade: 'Lavras' };

/** Conteúdo do arquivo no instante em que a folha abriu. */
let vistoPelaFolha: (string | undefined)[] = [];

beforeEach(() => {
  // O TanStack avisa os componentes num `setTimeout(0)`; o `reset()` do fim
  // de `exportar` cairia depois do `act` do teste. Numa microtarefa, o aviso
  // sai dentro do `act` que chamou o hook.
  notifyManager.setScheduler((avisar) => {
    void Promise.resolve().then(avisar);
  });
  mockDisco.clear();
  vistoPelaFolha = [];
  disponivel.mockReset().mockResolvedValue(true);
  compartilhar.mockReset().mockImplementation(async (uri: string) => {
    vistoPelaFolha.push(mockDisco.get(uri));
  });
});

afterEach(async () => {
  await act(async () => {
    await new Promise((resolver) => setTimeout(resolver, 0));
  });
  notifyManager.setScheduler((avisar) => setTimeout(avisar, 0));
});

/**
 * `QueryClient` em que o hook é que precisa desligar a nova tentativa e a
 * coleta por tempo: o padrão aqui é tentar 3 vezes, sem espera, e guardar a
 * mutação para sempre. Assim os testes provam o `retry: 0` e o `gcTime: 0`
 * dos hooks.
 */
function criarQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Number.POSITIVE_INFINITY },
      mutations: {
        retry: 3,
        retryDelay: 0,
        gcTime: Number.POSITIVE_INFINITY,
      },
    },
  });
}

function autenticado(opcoes: OpcoesDosProvedores = {}) {
  const armazenamento = criarArmazenamentoEmMemoria(TOKEN);
  const provedores = criarProvedoresBase({
    queryClient: criarQueryClient(),
    armazenamento,
    ...opcoes,
  });
  provedores.queryClient.setQueryData(chaves.meuPerfil(), PERFIL);
  return {
    ...provedores,
    armazenamento: armazenamento as ArmazenamentoEmMemoria,
  };
}

type Provedores = ReturnType<typeof autenticado>;

async function montar<T>(hook: () => T, provedores: Provedores) {
  const resultado = await renderHook(
    () => ({ sessao: useSessao(), dados: hook() }),
    { wrapper: provedores.wrapper },
  );
  await waitFor(() =>
    expect(resultado.result.current.sessao.status).toBe('autenticado'),
  );
  return resultado;
}

/** Tudo o que os caches do TanStack guardam, em texto. */
function textoDosCaches(provedores: Provedores): string {
  return JSON.stringify([
    provedores.queryClient
      .getMutationCache()
      .getAll()
      .map((mutacao) => mutacao.state),
    provedores.queryClient
      .getQueryCache()
      .getAll()
      .map((consulta) => consulta.state.data),
  ]);
}

async function esperarCacheDeMutacoesVazio(provedores: Provedores) {
  await waitFor(() =>
    expect(provedores.queryClient.getMutationCache().getAll()).toHaveLength(0),
  );
}

describe('useEntrar e useCadastrar: impressão da conta (CA50)', () => {
  const EMAIL = 'maria.silva@exemplo.com';

  it.each([
    ['useEntrar', useEntrar, 'POST /sessoes'],
    ['useCadastrar', useCadastrar, 'POST /contas'],
  ] as const)(
    '%s grava a impressão do e-mail enviado junto do token',
    async (_nome, hook, rota) => {
      const armazenamento = criarArmazenamentoEmMemoria();
      const provedores = criarProvedoresBase({
        queryClient: criarQueryClient(),
        armazenamento,
      });
      provedores.fetch.responder(rota, { corpo: { token: TOKEN_NOVO } });
      const { result } = await renderHook(
        () => ({ sessao: useSessao(), dados: hook() }),
        { wrapper: provedores.wrapper },
      );
      await waitFor(() => expect(result.current.sessao.status).toBe('anonimo'));

      await act(async () => {
        await result.current.dados.mutateAsync({ email: EMAIL, senha: SENHA });
      });

      expect(result.current.sessao.status).toBe('autenticado');
      expect(armazenamento.atual()).toBe(TOKEN_NOVO);
      expect(armazenamento.contaAtual()).toBe(impressaoDaConta(EMAIL));
      expect(armazenamento.contaAtual()).not.toContain(EMAIL);
      // A sessão aberta com senha confirma a exclusão com senha (D80): sem
      // método gravado, vale senha.
      expect(armazenamento.metodoAtual()).toBeNull();
      expect(result.current.sessao.metodo()).toBe('senha');
    },
  );
});

describe('useEntrar e useCadastrar sem conexão (CA58)', () => {
  const EMAIL = 'maria.silva@exemplo.com';

  afterEach(async () => {
    await act(async () => onlineManager.setOnline(true));
  });

  it.each([
    ['useEntrar', useEntrar, 'POST /sessoes'],
    ['useCadastrar', useCadastrar, 'POST /contas'],
  ] as const)(
    '%s falha na hora com ErroDeRede, não fica pausada e nada sai quando a rede volta',
    async (_nome, hook, rota) => {
      const armazenamento = criarArmazenamentoEmMemoria();
      const provedores = criarProvedoresBase({
        queryClient: criarQueryClient(),
        armazenamento,
      });
      // Sem rede, o fetch do aparelho falha; o que importa é a mutação não
      // esperar a rede voltar.
      provedores.fetch.responder(rota, { falhaDeRede: true });
      const { result, unmount } = await renderHook(
        () => ({ sessao: useSessao(), dados: hook() }),
        { wrapper: provedores.wrapper },
      );
      await waitFor(() => expect(result.current.sessao.status).toBe('anonimo'));
      await act(async () => onlineManager.setOnline(false));

      let pedido: Promise<unknown> = Promise.resolve();
      await act(async () => {
        pedido = result.current.dados
          .mutateAsync({ email: EMAIL, senha: SENHA })
          .catch(() => undefined);
      });

      await waitFor(() =>
        expect(result.current.dados.error).toBeInstanceOf(ErroDeRede),
      );
      expect(chaveDoErro(result.current.dados.error, 'nenhum').geral).toBe(
        'sem_conexao',
      );
      expect(result.current.dados.isPaused).toBe(false);
      const mutacoes = provedores.queryClient.getMutationCache().getAll();
      expect(mutacoes.map((m) => m.state.isPaused)).toEqual([false]);
      // Sem nova tentativa, mesmo com o padrão do cliente pedindo 3.
      expect(provedores.fetch.requisicoes).toHaveLength(1);

      await act(async () => onlineManager.setOnline(true));
      await act(async () => {
        await pedido;
      });

      expect(provedores.fetch.requisicoes).toHaveLength(1);
      expect(result.current.sessao.status).toBe('anonimo');
      expect(armazenamento.atual()).toBeNull();

      // A senha sai da memória quando a tela deixa de observar (`gcTime: 0`).
      await act(async () => unmount());
      await waitFor(() =>
        expect(provedores.queryClient.getMutationCache().getAll()).toHaveLength(
          0,
        ),
      );
    },
  );
});

describe('useSair sem esperar a rede (CA51)', () => {
  it('com o DELETE pendurado, a mutação termina, a saída local já aconteceu e o DELETE levou o token antigo', async () => {
    const base = criarFetchFalso().responder('DELETE /sessoes', {
      status: 204,
    });
    let soltar: () => void = () => undefined;
    const pendencia = new Promise<void>((resolver) => {
      soltar = resolver;
    });
    // Registra a requisição na hora, mas só responde quando o teste soltar.
    const fetch: FetchFalso = {
      ...base,
      fetch: (url, init) => {
        const resposta = base.fetch(url, init);
        return pendencia.then(() => resposta);
      },
    };
    const provedores = autenticado({ fetch });
    const { result } = await montar(useSair, provedores);

    await act(async () => {
      await result.current.dados.mutateAsync();
    });

    expect(result.current.sessao.status).toBe('anonimo');
    expect(provedores.armazenamento.atual()).toBeNull();
    expect(provedores.queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(base.ultima()).toMatchObject({
      metodo: 'DELETE',
      caminho: '/sessoes',
      cabecalhos: { authorization: `Bearer ${TOKEN}` },
    });
    await act(async () => soltar());
  });
});

describe('useExcluirConta (CA17)', () => {
  it('faz o POST só com a senha e encerra a sessão sem DELETE /sessoes', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exclusao', { status: 204 });
    const { result } = await montar(useExcluirConta, provedores);
    const geracao = result.current.sessao.geracao();

    await act(async () => {
      await result.current.dados.mutateAsync(SENHA);
    });

    expect(provedores.fetch.requisicoes).toHaveLength(1);
    expect(provedores.fetch.requisicoes[0]).toMatchObject({
      metodo: 'POST',
      caminho: '/contas/eu/exclusao',
      corpo: { senha: SENHA },
      cabecalhos: { authorization: `Bearer ${TOKEN}` },
    });
    expect(provedores.fetch.requisicoes[0]?.url).not.toContain(SENHA);
    expect(result.current.sessao.status).toBe('anonimo');
    expect(result.current.sessao.geracao()).not.toBe(geracao);
    expect(provedores.armazenamento.atual()).toBeNull();
    expect(provedores.queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(result.current.sessao.consumirRetorno()).toEqual({
      aviso: 'conta_excluida',
    });
  });

  it('depois do sucesso a mutação fica sem data e sem variables (CA24)', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exclusao', { status: 204 });
    const { result } = await montar(useExcluirConta, provedores);

    await act(async () => {
      result.current.dados.mutate(SENHA);
    });

    await waitFor(() => expect(result.current.sessao.status).toBe('anonimo'));
    await waitFor(() => expect(result.current.dados.status).toBe('idle'));
    expect(result.current.dados.variables).toBeUndefined();
    expect(result.current.dados.data).toBeUndefined();
    await esperarCacheDeMutacoesVazio(provedores);
    expect(textoDosCaches(provedores)).not.toContain(SENHA);
  });

  it('403 senha_incorreta sobe cru, vira senha_incorreta e nada muda', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exclusao', {
      status: 403,
      corpo: { erro: 'senha_incorreta' },
    });
    const { result } = await montar(useExcluirConta, provedores);

    await act(async () => {
      await result.current.dados.mutateAsync(SENHA).catch(() => undefined);
    });

    await waitFor(() =>
      expect(result.current.dados.error).toBeInstanceOf(ErroDaApi),
    );
    const erro = result.current.dados.error;
    expect(chaveDoErro(erro, 'nenhum')).toEqual({
      geral: 'senha_incorreta',
      campos: {},
    });
    expect(JSON.stringify(erro)).not.toContain(SENHA);
    expect(String(erro)).not.toContain(SENHA);
    expect(result.current.sessao.status).toBe('autenticado');
    expect(provedores.armazenamento.atual()).toBe(TOKEN);
    expect(provedores.queryClient.getQueryData(chaves.meuPerfil())).toEqual(
      PERFIL,
    );
    expect(result.current.sessao.consumirRetorno()).toEqual({});
  });

  it('429 vira o texto de muitas ações (CA20) e a sessão continua', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exclusao', {
      status: 429,
      corpo: { erro: 'muitas_requisicoes' },
    });
    const { result } = await montar(useExcluirConta, provedores);

    await act(async () => {
      await result.current.dados.mutateAsync(SENHA).catch(() => undefined);
    });

    await waitFor(() => expect(result.current.dados.isError).toBe(true));
    expect(chaveDoErro(result.current.dados.error, 'nenhum').geral).toBe(
      'muitas_tentativas_acao',
    );
    expect(result.current.sessao.status).toBe('autenticado');
  });

  it('sem nova tentativa: um 500 faz um POST só', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exclusao', { status: 500 });
    const { result } = await montar(useExcluirConta, provedores);

    await act(async () => {
      await result.current.dados.mutateAsync(SENHA).catch(() => undefined);
    });

    await waitFor(() => expect(result.current.dados.isError).toBe(true));
    expect(provedores.fetch.requisicoes).toHaveLength(1);
  });

  it('offline falha na hora com ErroDeRede, sem ficar pausada', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exclusao', {
      falhaDeRede: true,
    });
    const { result } = await montar(useExcluirConta, provedores);
    await act(async () => onlineManager.setOnline(false));
    try {
      await act(async () => {
        await result.current.dados.mutateAsync(SENHA).catch(() => undefined);
      });

      await waitFor(() =>
        expect(result.current.dados.error).toBeInstanceOf(ErroDeRede),
      );
      expect(result.current.dados.isPaused).toBe(false);
      expect(result.current.sessao.status).toBe('autenticado');
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
  });

  it('a mutação com a senha sai do cache quando a tela deixa de observar', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exclusao', {
      status: 403,
      corpo: { erro: 'senha_incorreta' },
    });
    const { result, unmount } = await montar(useExcluirConta, provedores);
    await act(async () => {
      await result.current.dados.mutateAsync(SENHA).catch(() => undefined);
    });
    await waitFor(() => expect(result.current.dados.isError).toBe(true));

    await act(async () => unmount());

    await esperarCacheDeMutacoesVazio(provedores);
  });

  it('se outra sessão começou durante o POST, não a derruba', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exclusao', {
      status: 204,
      demoraMs: 30,
    });
    const { result } = await montar(useExcluirConta, provedores);

    let pedido: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pedido = result.current.dados.mutateAsync(SENHA);
      await Promise.resolve();
    });
    await act(() => result.current.sessao.entrar(TOKEN_NOVO));
    await act(async () => {
      await pedido;
    });

    expect(result.current.sessao.status).toBe('autenticado');
    expect(provedores.armazenamento.atual()).toBe(TOKEN_NOVO);
    expect(result.current.sessao.consumirRetorno()).toEqual({});
    await waitFor(() => expect(result.current.dados.status).toBe('idle'));
  });
});

describe('useExportarDados (CA19)', () => {
  it('faz o POST só com a senha, compartilha o arquivo e o apaga', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exportacao', {
      corpo: EXPORTACAO,
    });
    const { result } = await montar(useExportarDados, provedores);

    let resultado: ResultadoDaExportacao | undefined;
    await act(async () => {
      resultado = await result.current.dados.exportar(SENHA);
    });

    expect(resultado).toEqual({ tipo: 'compartilhado' });
    expect(provedores.fetch.requisicoes).toHaveLength(1);
    expect(provedores.fetch.requisicoes[0]).toMatchObject({
      metodo: 'POST',
      caminho: '/contas/eu/exportacao',
      corpo: { senha: SENHA },
      cabecalhos: { authorization: `Bearer ${TOKEN}` },
    });
    expect(compartilhar).toHaveBeenCalledTimes(1);
    expect(compartilhar.mock.calls[0]?.[0]).toMatch(
      /^file:\/\/\/cache\/trampo-ja-meus-dados-\d{4}-\d{2}-\d{2}\.json$/,
    );
    expect(vistoPelaFolha.map((texto) => JSON.parse(texto ?? ''))).toEqual([
      EXPORTACAO,
    ]);
    expect(mockDisco.size).toBe(0);
    expect(result.current.sessao.status).toBe('autenticado');
  });

  it('nem a senha nem o JSON ficam no cache de mutações ou de consultas (CA24)', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exportacao', {
      corpo: EXPORTACAO,
    });
    const { result } = await montar(useExportarDados, provedores);

    await act(async () => {
      await result.current.dados.exportar(SENHA);
    });

    await esperarCacheDeMutacoesVazio(provedores);
    const caches = textoDosCaches(provedores);
    expect(caches).not.toContain(SENHA);
    expect(caches).not.toContain(SENTINELA_DO_JSON);
    expect(JSON.stringify(result.current.dados)).not.toContain(
      SENTINELA_DO_JSON,
    );
  });

  it('exportando vale true até a folha fechar', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exportacao', {
      corpo: EXPORTACAO,
    });
    let fecharFolha: () => void = () => undefined;
    compartilhar.mockImplementation(
      () =>
        new Promise<void>((resolver) => {
          fecharFolha = resolver;
        }),
    );
    const { result } = await montar(useExportarDados, provedores);
    expect(result.current.dados.exportando).toBe(false);

    let pedido: Promise<ResultadoDaExportacao> | undefined;
    await act(async () => {
      pedido = result.current.dados.exportar(SENHA);
    });
    await waitFor(() => expect(compartilhar).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.dados.exportando).toBe(true));

    await act(async () => {
      fecharFolha();
      await pedido;
    });
    await waitFor(() => expect(result.current.dados.exportando).toBe(false));
  });

  it('sem folha no aparelho devolve indisponivel e não grava arquivo', async () => {
    disponivel.mockResolvedValue(false);
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exportacao', {
      corpo: EXPORTACAO,
    });
    const { result } = await montar(useExportarDados, provedores);

    let resultado: ResultadoDaExportacao | undefined;
    await act(async () => {
      resultado = await result.current.dados.exportar(SENHA);
    });

    expect(resultado).toEqual({ tipo: 'indisponivel' });
    expect(compartilhar).not.toHaveBeenCalled();
    expect(mockDisco.size).toBe(0);
  });

  it('quando a folha falha, devolve indisponivel e o arquivo é apagado', async () => {
    compartilhar.mockImplementation(async (uri: string) => {
      vistoPelaFolha.push(mockDisco.get(uri));
      throw new Error(`falha da folha em ${uri}`);
    });
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exportacao', {
      corpo: EXPORTACAO,
    });
    const { result } = await montar(useExportarDados, provedores);

    let resultado: ResultadoDaExportacao | undefined;
    await act(async () => {
      resultado = await result.current.dados.exportar(SENHA);
    });

    expect(resultado).toEqual({ tipo: 'indisponivel' });
    expect(vistoPelaFolha).toHaveLength(1);
    expect(mockDisco.size).toBe(0);
  });

  it.each([
    [
      '403 senha_incorreta',
      { status: 403, corpo: { erro: 'senha_incorreta' } },
      'senha_incorreta',
    ],
    [
      '429',
      { status: 429, corpo: { erro: 'muitas_requisicoes' } },
      'muitas_tentativas_acao',
    ],
    ['ErroDeRede', { falhaDeRede: true }, 'sem_conexao'],
    ['500', { status: 500 }, 'erro_servidor'],
    ['resposta sem formato', { corpo: { outra: 1 } }, 'erro_servidor'],
  ] as const)(
    '%s devolve erro cru, sem compartilhar nem guardar a senha',
    async (_nome, resposta, chave) => {
      const provedores = autenticado();
      provedores.fetch.responder('POST /contas/eu/exportacao', resposta);
      const { result } = await montar(useExportarDados, provedores);

      let resultado: ResultadoDaExportacao | undefined;
      await act(async () => {
        resultado = await result.current.dados.exportar(SENHA);
      });

      expect(resultado?.tipo).toBe('erro');
      const erro = resultado?.tipo === 'erro' ? resultado.erro : undefined;
      expect(chaveDoErro(erro, 'nenhum').geral).toBe(chave);
      expect(String(erro)).not.toContain(SENHA);
      expect(JSON.stringify(erro)).not.toContain(SENHA);
      expect(compartilhar).not.toHaveBeenCalled();
      expect(mockDisco.size).toBe(0);
      // Sem nova tentativa, mesmo com o padrão do QueryClient em 3.
      expect(provedores.fetch.requisicoes).toHaveLength(1);
      expect(result.current.sessao.status).toBe('autenticado');
      // O `reset()` do fim tira a senha (`variables`) também no erro.
      await esperarCacheDeMutacoesVazio(provedores);
    },
  );

  it('offline falha na hora com ErroDeRede, sem ficar pausada', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exportacao', {
      falhaDeRede: true,
    });
    const { result } = await montar(useExportarDados, provedores);
    await act(async () => onlineManager.setOnline(false));
    try {
      let resultado: ResultadoDaExportacao | undefined;
      await act(async () => {
        resultado = await result.current.dados.exportar(SENHA);
      });

      expect(resultado?.tipo).toBe('erro');
      expect(resultado?.tipo === 'erro' && resultado.erro).toBeInstanceOf(
        ErroDeRede,
      );
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
  });

  it('se a sessão mudou durante o POST, devolve descartada e não compartilha', async () => {
    const provedores = autenticado();
    provedores.fetch
      .responder('POST /contas/eu/exportacao', {
        corpo: EXPORTACAO,
        demoraMs: 30,
      })
      .responder('DELETE /sessoes', { status: 204 });
    const { result } = await montar(useExportarDados, provedores);

    let pedido: Promise<ResultadoDaExportacao> | undefined;
    await act(async () => {
      pedido = result.current.dados.exportar(SENHA);
      await Promise.resolve();
    });
    await act(() => result.current.sessao.sair());
    let resultado: ResultadoDaExportacao | undefined;
    await act(async () => {
      resultado = await pedido;
    });

    expect(resultado).toEqual({ tipo: 'descartada' });
    expect(disponivel).not.toHaveBeenCalled();
    expect(compartilhar).not.toHaveBeenCalled();
    expect(mockDisco.size).toBe(0);
    await esperarCacheDeMutacoesVazio(provedores);
    expect(textoDosCaches(provedores)).not.toContain(SENTINELA_DO_JSON);
  });

  it('se a sessão mudou com a folha aberta, devolve descartada e apaga o arquivo', async () => {
    const provedores = autenticado();
    provedores.fetch
      .responder('POST /contas/eu/exportacao', { corpo: EXPORTACAO })
      .responder('DELETE /sessoes', { status: 204 });
    let fecharFolha: () => void = () => undefined;
    compartilhar.mockImplementation(
      () =>
        new Promise<void>((resolver) => {
          fecharFolha = resolver;
        }),
    );
    const { result } = await montar(useExportarDados, provedores);

    let pedido: Promise<ResultadoDaExportacao> | undefined;
    await act(async () => {
      pedido = result.current.dados.exportar(SENHA);
    });
    await waitFor(() => expect(compartilhar).toHaveBeenCalledTimes(1));
    await act(() => result.current.sessao.sair());
    let resultado: ResultadoDaExportacao | undefined;
    await act(async () => {
      fecharFolha();
      resultado = await pedido;
    });

    expect(resultado).toEqual({ tipo: 'descartada' });
    expect(mockDisco.size).toBe(0);
  });

  it('se a sessão mudou durante um erro, devolve descartada', async () => {
    const provedores = autenticado();
    provedores.fetch
      .responder('POST /contas/eu/exportacao', {
        status: 403,
        corpo: { erro: 'senha_incorreta' },
        demoraMs: 30,
      })
      .responder('DELETE /sessoes', { status: 204 });
    const { result } = await montar(useExportarDados, provedores);

    let pedido: Promise<ResultadoDaExportacao> | undefined;
    await act(async () => {
      pedido = result.current.dados.exportar(SENHA);
      await Promise.resolve();
    });
    await act(() => result.current.sessao.sair());
    let resultado: ResultadoDaExportacao | undefined;
    await act(async () => {
      resultado = await pedido;
    });

    expect(resultado).toEqual({ tipo: 'descartada' });
    await waitFor(() => expect(result.current.dados.exportando).toBe(false));
  });

  it('toque duplo faz um POST só; a segunda chamada é descartada', async () => {
    const provedores = autenticado();
    provedores.fetch.responder('POST /contas/eu/exportacao', {
      corpo: EXPORTACAO,
      demoraMs: 20,
    });
    const { result } = await montar(useExportarDados, provedores);

    let resultados: ResultadoDaExportacao[] = [];
    await act(async () => {
      const { exportar } = result.current.dados;
      resultados = await Promise.all([exportar(SENHA), exportar(SENHA)]);
    });

    expect(resultados).toEqual([
      { tipo: 'compartilhado' },
      { tipo: 'descartada' },
    ]);
    expect(provedores.fetch.requisicoes).toHaveLength(1);
    expect(compartilhar).toHaveBeenCalledTimes(1);

    // Terminada a primeira, pode exportar de novo.
    await act(async () => {
      resultados = [await result.current.dados.exportar(SENHA)];
    });
    expect(resultados).toEqual([{ tipo: 'compartilhado' }]);
    expect(provedores.fetch.requisicoes).toHaveLength(2);
    await waitFor(() => expect(result.current.dados.exportando).toBe(false));
  });

  it('nada vai para o console, no sucesso nem nas falhas (CA24)', async () => {
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (metodo) => jest.spyOn(console, metodo).mockImplementation(() => {}),
    );
    let chamadas: unknown[] = [];
    try {
      const provedores = autenticado();
      provedores.fetch
        .responder('POST /contas/eu/exportacao', [
          { corpo: EXPORTACAO },
          { status: 403, corpo: { erro: 'senha_incorreta' } },
          { corpo: EXPORTACAO },
        ])
        .responder('POST /contas/eu/exclusao', [
          { status: 403, corpo: { erro: 'senha_incorreta' } },
          { status: 204 },
        ]);
      const { result } = await montar(
        () => ({ exportacao: useExportarDados(), exclusao: useExcluirConta() }),
        provedores,
      );

      await act(async () => {
        await result.current.dados.exportacao.exportar(SENHA);
        await result.current.dados.exportacao.exportar(SENHA);
      });
      compartilhar.mockRejectedValueOnce(new Error('falha da folha'));
      await act(async () => {
        await result.current.dados.exportacao.exportar(SENHA);
      });
      await act(async () => {
        await result.current.dados.exclusao
          .mutateAsync(SENHA)
          .catch(() => undefined);
      });
      await act(async () => {
        await result.current.dados.exclusao.mutateAsync(SENHA);
      });
      await waitFor(() => expect(result.current.sessao.status).toBe('anonimo'));
      chamadas = espioes.flatMap((espiao) => espiao.mock.calls);
    } finally {
      for (const espiao of espioes) {
        espiao.mockRestore();
      }
    }
    expect(chamadas).toEqual([]);
  });
});

// Login com Google (ADR-012). Valores fictícios: o ID token é uma sentinela
// que nunca pode aparecer em estado, cache, resultado ou console (CA104).
const ID_TOKEN = 'id-token-sentinela-7f3a';
const EMAIL_GOOGLE = 'pessoa.sentinela@exemplo.com';
const ROTA_GOOGLE = 'POST /sessoes/google';

function anonimoComGoogle(google: LoginGoogleFalso = googleComSucesso()) {
  const armazenamento = criarArmazenamentoEmMemoria();
  const provedores = criarProvedoresBase({
    queryClient: criarQueryClient(),
    armazenamento,
    loginGoogle: google,
  });
  return { ...provedores, armazenamento };
}

function googleComSucesso(): LoginGoogleFalso {
  return criarLoginGoogleFalso({
    padrao: sucessoDoGoogle(ID_TOKEN, EMAIL_GOOGLE),
  });
}

async function montarAnonimo<T>(
  hook: () => T,
  provedores: ReturnType<typeof anonimoComGoogle>,
) {
  const resultado = await renderHook(
    () => ({ sessao: useSessao(), dados: hook() }),
    { wrapper: provedores.wrapper },
  );
  await waitFor(() =>
    expect(resultado.result.current.sessao.status).toBe('anonimo'),
  );
  return resultado;
}

/** O que o hook expõe, sem as funções, em texto. */
function textoDoEstado(valor: unknown): string {
  return JSON.stringify(valor);
}

describe('useEntrarComGoogle: conta existente (CA99)', () => {
  it('pede a conta, manda só o ID token e abre a sessão Google com a impressão do e-mail', async () => {
    const provedores = anonimoComGoogle();
    provedores.fetch.responder(ROTA_GOOGLE, { corpo: { token: TOKEN_NOVO } });
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);
    expect(result.current.dados.disponivel).toBe(true);
    expect(result.current.dados.etapa).toBe('ocioso');

    let resultado: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      resultado = await result.current.dados.iniciar();
    });

    expect(resultado).toEqual({ tipo: 'entrou', email: EMAIL_GOOGLE });
    expect(provedores.fetch.requisicoes).toHaveLength(1);
    expect(provedores.fetch.requisicoes[0]).toMatchObject({
      metodo: 'POST',
      caminho: '/sessoes/google',
      corpo: { idToken: ID_TOKEN },
    });
    expect(
      Object.keys(provedores.fetch.requisicoes[0]?.corpo as object),
    ).toEqual(['idToken']);
    expect(provedores.fetch.requisicoes[0]?.cabecalhos).not.toHaveProperty(
      'authorization',
    );
    expect(result.current.sessao.status).toBe('autenticado');
    expect(result.current.sessao.metodo()).toBe('google');
    expect(provedores.armazenamento.atual()).toBe(TOKEN_NOVO);
    expect(provedores.armazenamento.contaAtual()).toBe(
      impressaoDaConta(EMAIL_GOOGLE),
    );
    expect(provedores.armazenamento.metodoAtual()).toBe('google');
    expect(result.current.dados.etapa).toBe('ocioso');
    expect(result.current.dados.erro).toBeUndefined();
  });

  it('o ID token não fica em estado, resultado, cache de mutações nem secure-store (CA104)', async () => {
    const provedores = anonimoComGoogle();
    provedores.fetch.responder(ROTA_GOOGLE, { corpo: { token: TOKEN_NOVO } });
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

    let resultado: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      resultado = await result.current.dados.iniciar();
    });

    await esperarCacheDeMutacoesVazio(provedores);
    for (const texto of [
      textoDoEstado(result.current.dados),
      textoDoEstado(resultado),
      textoDosCaches(provedores),
      String(provedores.armazenamento.atual()),
      String(provedores.armazenamento.contaAtual()),
      String(provedores.armazenamento.metodoAtual()),
    ]) {
      expect(texto).not.toContain(ID_TOKEN);
    }
  });

  it('enquanto a escolha está aberta, a etapa é google; um segundo toque é descartado', async () => {
    const google = googleComSucesso();
    const provedores = anonimoComGoogle(google);
    provedores.fetch.responder(ROTA_GOOGLE, { corpo: { token: TOKEN_NOVO } });
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);
    const escolha = google.adiar();

    let primeiro: Promise<ResultadoDoEntrarComGoogle> = Promise.resolve({
      tipo: 'descartado',
    });
    await act(async () => {
      primeiro = result.current.dados.iniciar();
    });
    expect(result.current.dados.etapa).toBe('google');

    let segundo: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      segundo = await result.current.dados.iniciar();
    });
    expect(segundo).toEqual({ tipo: 'descartado' });

    await act(async () => {
      escolha.resolver(sucessoDoGoogle(ID_TOKEN, EMAIL_GOOGLE));
      await primeiro;
    });
    expect(google.chamadas()).toBe(1);
    expect(provedores.fetch.requisicoes).toHaveLength(1);
    expect(result.current.sessao.status).toBe('autenticado');
  });

  it('enquanto a API responde, a etapa é enviando', async () => {
    const provedores = anonimoComGoogle();
    provedores.fetch.responder(ROTA_GOOGLE, {
      corpo: { token: TOKEN_NOVO },
      demoraMs: 300,
    });
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

    let pedido: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pedido = result.current.dados.iniciar();
    });
    await waitFor(() => expect(result.current.dados.etapa).toBe('enviando'));
    await act(async () => {
      await pedido;
    });
    expect(result.current.dados.etapa).toBe('ocioso');
  });

  it('cancelar a escolha de conta não faz nada: sem pedido e sem erro', async () => {
    const google = googleComSucesso();
    google.responder({ tipo: 'cancelado' });
    const provedores = anonimoComGoogle(google);
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

    let resultado: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      resultado = await result.current.dados.iniciar();
    });

    expect(resultado).toEqual({ tipo: 'cancelado' });
    expect(provedores.fetch.requisicoes).toHaveLength(0);
    expect(result.current.dados.etapa).toBe('ocioso');
    expect(result.current.dados.erro).toBeUndefined();
    expect(result.current.sessao.status).toBe('anonimo');
  });

  it.each([
    [{ tipo: 'sem_play_services' } as const, 'sem_play_services'],
    [{ tipo: 'falha' } as const, 'google_indisponivel'],
  ])('o SDK devolve %j: erro %s, sem pedido à API', async (doGoogle, chave) => {
    const google = googleComSucesso();
    google.responder(doGoogle);
    const provedores = anonimoComGoogle(google);
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

    let resultado: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      resultado = await result.current.dados.iniciar();
    });

    expect(resultado).toEqual({ tipo: 'erro', chave });
    expect(result.current.dados.erro).toBe(chave);
    expect(result.current.dados.etapa).toBe('ocioso');
    expect(provedores.fetch.requisicoes).toHaveLength(0);
  });

  it.each([
    [401, 'token_google_invalido', 'token_google_invalido'],
    [403, 'email_nao_verificado', 'email_nao_verificado'],
    [409, 'email_em_uso', 'email_com_senha'],
    [429, 'muitas_requisicoes', 'muitas_tentativas'],
    [503, 'google_indisponivel', 'google_indisponivel'],
    [503, 'google_nao_configurado', 'google_nao_configurado'],
    [500, 'erro_interno', 'erro_servidor'],
  ])(
    'a API responde %i %s: erro %s, sem sessão e sem nova tentativa',
    async (status, codigo, chave) => {
      const provedores = anonimoComGoogle();
      provedores.fetch.responder(ROTA_GOOGLE, {
        status,
        corpo: { erro: codigo },
      });
      const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

      let resultado: ResultadoDoEntrarComGoogle | undefined;
      await act(async () => {
        resultado = await result.current.dados.iniciar();
      });

      expect(resultado).toEqual({ tipo: 'erro', chave });
      expect(result.current.dados.erro).toBe(chave);
      expect(result.current.dados.etapa).toBe('ocioso');
      expect(result.current.sessao.status).toBe('anonimo');
      expect(provedores.armazenamento.atual()).toBeNull();
      expect(provedores.fetch.requisicoes).toHaveLength(1);
      await esperarCacheDeMutacoesVazio(provedores);
    },
  );

  it('um novo início limpa o erro anterior', async () => {
    const google = googleComSucesso();
    google.responder({ tipo: 'falha' });
    const provedores = anonimoComGoogle(google);
    provedores.fetch.responder(ROTA_GOOGLE, { corpo: { token: TOKEN_NOVO } });
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

    await act(async () => {
      await result.current.dados.iniciar();
    });
    expect(result.current.dados.erro).toBe('google_indisponivel');
    await act(async () => {
      await result.current.dados.iniciar();
    });
    expect(result.current.dados.erro).toBeUndefined();
    expect(result.current.sessao.status).toBe('autenticado');
  });

  it('limparErro apaga o erro sem mudar a etapa', async () => {
    const google = googleComSucesso();
    google.responder({ tipo: 'falha' });
    const provedores = anonimoComGoogle(google);
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);
    await act(async () => {
      await result.current.dados.iniciar();
    });
    expect(result.current.dados.erro).toBe('google_indisponivel');

    await act(async () => result.current.dados.limparErro());

    expect(result.current.dados.erro).toBeUndefined();
    expect(result.current.dados.etapa).toBe('ocioso');
  });

  it('offline falha na hora com sem_conexao, sem ficar pausada (networkMode always)', async () => {
    const provedores = anonimoComGoogle();
    provedores.fetch.responder(ROTA_GOOGLE, { falhaDeRede: true });
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);
    await act(async () => onlineManager.setOnline(false));
    try {
      let resultado: ResultadoDoEntrarComGoogle | undefined;
      await act(async () => {
        resultado = await result.current.dados.iniciar();
      });

      expect(resultado).toEqual({ tipo: 'erro', chave: 'sem_conexao' });
      expect(provedores.fetch.requisicoes).toHaveLength(1);
      await esperarCacheDeMutacoesVazio(provedores);
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
    expect(provedores.fetch.requisicoes).toHaveLength(1);
  });

  it('com o Google indisponível, disponivel é false e iniciar não abre nada útil', async () => {
    const google = criarLoginGoogleFalso({ disponivel: false });
    const provedores = anonimoComGoogle(google);
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

    expect(result.current.dados.disponivel).toBe(false);
    await act(async () => {
      await result.current.dados.iniciar();
    });
    expect(provedores.fetch.requisicoes).toHaveLength(0);
    expect(result.current.dados.erro).toBe('google_indisponivel');
  });
});

describe('useEntrarComGoogle e useConfirmarComGoogle com uma porta que rejeita', () => {
  it('a rejeição vira google_indisponivel e a etapa não fica presa', async () => {
    const google: LoginGoogleFalso = {
      ...googleComSucesso(),
      obterIdToken: async () => {
        throw new Error(`falha com ${ID_TOKEN}`);
      },
    };
    const provedores = anonimoComGoogle(google);
    const { result } = await montarAnonimo(
      () => ({
        entrar: useEntrarComGoogle(),
        confirmar: useConfirmarComGoogle(),
      }),
      provedores,
    );

    let resultado: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      resultado = await result.current.dados.entrar.iniciar();
      await result.current.dados.confirmar.confirmar();
    });

    expect(resultado).toEqual({ tipo: 'erro', chave: 'google_indisponivel' });
    expect(result.current.dados.entrar.etapa).toBe('ocioso');
    expect(result.current.dados.confirmar.situacao).toBe('pendente');
    expect(result.current.dados.confirmar.erro).toBe('google_indisponivel');
  });
});

describe('useEntrarComGoogle: primeira entrada (CA100)', () => {
  const ACEITE = { status: 409, corpo: { erro: 'aceite_obrigatorio' } };

  it('409 aceite_obrigatorio leva à confirmação; confirmar reenvia o mesmo ID token com o aceite', async () => {
    const google = googleComSucesso();
    const provedores = anonimoComGoogle(google);
    provedores.fetch.responder(ROTA_GOOGLE, [
      ACEITE,
      { status: 201, corpo: { token: TOKEN_NOVO } },
    ]);
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

    let primeiro: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      primeiro = await result.current.dados.iniciar();
    });

    expect(primeiro).toEqual({ tipo: 'confirmar' });
    expect(result.current.dados.etapa).toBe('confirmar');
    expect(result.current.dados.email).toBe(EMAIL_GOOGLE);
    expect(result.current.dados.erro).toBeUndefined();
    expect(result.current.sessao.status).toBe('anonimo');
    // O ID token espera só no ref: nem no estado nem no cache.
    await esperarCacheDeMutacoesVazio(provedores);
    expect(textoDoEstado(result.current.dados)).not.toContain(ID_TOKEN);
    expect(textoDosCaches(provedores)).not.toContain(ID_TOKEN);

    let segundo: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      segundo = await result.current.dados.confirmarCriacao();
    });

    expect(segundo).toEqual({ tipo: 'entrou', email: EMAIL_GOOGLE });
    expect(google.chamadas()).toBe(1);
    expect(provedores.fetch.requisicoes.map((r) => r.corpo)).toEqual([
      { idToken: ID_TOKEN },
      { idToken: ID_TOKEN, aceiteDosTermos: true },
    ]);
    expect(result.current.sessao.status).toBe('autenticado');
    expect(result.current.sessao.metodo()).toBe('google');
    expect(result.current.dados.etapa).toBe('ocioso');
    expect(result.current.dados.email).toBeUndefined();
    await esperarCacheDeMutacoesVazio(provedores);
    expect(textoDosCaches(provedores)).not.toContain(ID_TOKEN);
  });

  it('durante a criação a etapa é criando, com o e-mail', async () => {
    const provedores = anonimoComGoogle();
    provedores.fetch.responder(ROTA_GOOGLE, [
      ACEITE,
      { status: 201, corpo: { token: TOKEN_NOVO }, demoraMs: 300 },
    ]);
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);
    await act(async () => {
      await result.current.dados.iniciar();
    });

    let pedido: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pedido = result.current.dados.confirmarCriacao();
    });
    await waitFor(() => expect(result.current.dados.etapa).toBe('criando'));
    expect(result.current.dados.email).toBe(EMAIL_GOOGLE);
    await act(async () => {
      await pedido;
    });
    expect(result.current.sessao.status).toBe('autenticado');
  });

  it('cancelar a confirmação não cria nada e esquece o ID token', async () => {
    const provedores = anonimoComGoogle();
    provedores.fetch.responder(ROTA_GOOGLE, [
      ACEITE,
      { status: 201, corpo: { token: TOKEN_NOVO } },
    ]);
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);
    await act(async () => {
      await result.current.dados.iniciar();
    });

    await act(async () => result.current.dados.cancelar());

    expect(result.current.dados.etapa).toBe('ocioso');
    expect(result.current.dados.email).toBeUndefined();
    let depois: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      depois = await result.current.dados.confirmarCriacao();
    });
    expect(depois).toEqual({ tipo: 'descartado' });
    expect(provedores.fetch.requisicoes).toHaveLength(1);
    expect(result.current.sessao.status).toBe('anonimo');
  });

  it('confirmar fora da etapa confirmar é descartado, sem pedido', async () => {
    const provedores = anonimoComGoogle();
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

    let resultado: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      resultado = await result.current.dados.confirmarCriacao();
    });
    await act(async () => result.current.dados.cancelar());

    expect(resultado).toEqual({ tipo: 'descartado' });
    expect(provedores.fetch.requisicoes).toHaveLength(0);
    expect(result.current.dados.etapa).toBe('ocioso');
  });

  it('erro passageiro na criação (rede) fica na confirmação e permite tentar de novo com o mesmo token', async () => {
    const provedores = anonimoComGoogle();
    provedores.fetch.responder(ROTA_GOOGLE, [
      ACEITE,
      { falhaDeRede: true },
      { status: 201, corpo: { token: TOKEN_NOVO } },
    ]);
    const { result } = await montarAnonimo(useEntrarComGoogle, provedores);
    await act(async () => {
      await result.current.dados.iniciar();
    });

    let falha: ResultadoDoEntrarComGoogle | undefined;
    await act(async () => {
      falha = await result.current.dados.confirmarCriacao();
    });
    expect(falha).toEqual({ tipo: 'erro', chave: 'sem_conexao' });
    expect(result.current.dados.etapa).toBe('confirmar');
    expect(result.current.dados.erro).toBe('sem_conexao');
    expect(result.current.dados.email).toBe(EMAIL_GOOGLE);

    await act(async () => {
      await result.current.dados.confirmarCriacao();
    });
    expect(result.current.sessao.status).toBe('autenticado');
    expect(provedores.fetch.requisicoes.map((r) => r.corpo)).toEqual([
      { idToken: ID_TOKEN },
      { idToken: ID_TOKEN, aceiteDosTermos: true },
      { idToken: ID_TOKEN, aceiteDosTermos: true },
    ]);
  });

  it.each([
    [409, 'email_em_uso', 'email_com_senha'],
    [401, 'token_google_invalido', 'token_google_invalido'],
  ])(
    'erro definitivo na criação (%i %s) volta ao início com %s e esquece o token',
    async (status, codigo, chave) => {
      const provedores = anonimoComGoogle();
      provedores.fetch.responder(ROTA_GOOGLE, [
        ACEITE,
        { status, corpo: { erro: codigo } },
      ]);
      const { result } = await montarAnonimo(useEntrarComGoogle, provedores);
      await act(async () => {
        await result.current.dados.iniciar();
      });

      await act(async () => {
        await result.current.dados.confirmarCriacao();
      });

      expect(result.current.dados.etapa).toBe('ocioso');
      expect(result.current.dados.erro).toBe(chave);
      let depois: ResultadoDoEntrarComGoogle | undefined;
      await act(async () => {
        depois = await result.current.dados.confirmarCriacao();
      });
      expect(depois).toEqual({ tipo: 'descartado' });
      expect(provedores.fetch.requisicoes).toHaveLength(2);
    },
  );

  it('desmontar na confirmação não cria nada nem avisa no console', async () => {
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (metodo) => jest.spyOn(console, metodo).mockImplementation(() => {}),
    );
    try {
      const provedores = anonimoComGoogle();
      provedores.fetch.responder(ROTA_GOOGLE, ACEITE);
      const { result, unmount } = await montarAnonimo(
        useEntrarComGoogle,
        provedores,
      );
      await act(async () => {
        await result.current.dados.iniciar();
      });

      await act(async () => unmount());

      expect(provedores.fetch.requisicoes).toHaveLength(1);
      await esperarCacheDeMutacoesVazio(provedores);
      expect(textoDosCaches(provedores)).not.toContain(ID_TOKEN);
      for (const espiao of espioes) {
        expect(espiao).not.toHaveBeenCalled();
      }
    } finally {
      for (const espiao of espioes) {
        espiao.mockRestore();
      }
    }
  });

  it('nada vai para o console no fluxo inteiro (CA104)', async () => {
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (metodo) => jest.spyOn(console, metodo).mockImplementation(() => {}),
    );
    try {
      const google = googleComSucesso();
      google.responder({ tipo: 'falha' });
      const provedores = anonimoComGoogle(google);
      provedores.fetch.responder(ROTA_GOOGLE, [
        { status: 401, corpo: { erro: 'token_google_invalido' } },
        ACEITE,
        { status: 201, corpo: { token: TOKEN_NOVO } },
      ]);
      const { result } = await montarAnonimo(useEntrarComGoogle, provedores);

      for (let i = 0; i < 3; i += 1) {
        await act(async () => {
          await result.current.dados.iniciar();
        });
      }
      await act(async () => {
        await result.current.dados.confirmarCriacao();
      });
      expect(result.current.sessao.status).toBe('autenticado');
      for (const espiao of espioes) {
        expect(espiao).not.toHaveBeenCalled();
      }
    } finally {
      for (const espiao of espioes) {
        espiao.mockRestore();
      }
    }
  });
});

describe('useConfirmarComGoogle com useExcluirConta e useExportarDados (CA103, CA104)', () => {
  function autenticadoComGoogle(google: LoginGoogleFalso = googleComSucesso()) {
    const armazenamento = criarArmazenamentoEmMemoria(
      TOKEN,
      impressaoDaConta(EMAIL_GOOGLE),
      'google',
    );
    const provedores = criarProvedoresBase({
      queryClient: criarQueryClient(),
      armazenamento,
      loginGoogle: google,
    });
    provedores.queryClient.setQueryData(chaves.meuPerfil(), PERFIL);
    return { ...provedores, armazenamento, google };
  }

  function useTela() {
    return {
      confirmacao: useConfirmarComGoogle(),
      exclusao: useExcluirConta(),
      exportacao: useExportarDados(),
    };
  }

  it('confirmar abre a escolha (confirmando) e guarda o token fora do estado (confirmado, com e-mail)', async () => {
    const provedores = autenticadoComGoogle();
    const escolha = provedores.google.adiar();
    const { result } = await montar(useTela, provedores);
    expect(result.current.sessao.metodo()).toBe('google');
    expect(result.current.dados.confirmacao.disponivel).toBe(true);
    expect(result.current.dados.confirmacao.situacao).toBe('pendente');

    let pedido: Promise<void> = Promise.resolve();
    await act(async () => {
      pedido = result.current.dados.confirmacao.confirmar();
    });
    expect(result.current.dados.confirmacao.situacao).toBe('confirmando');

    await act(async () => {
      escolha.resolver(sucessoDoGoogle(ID_TOKEN, EMAIL_GOOGLE));
      await pedido;
    });

    expect(result.current.dados.confirmacao.situacao).toBe('confirmado');
    expect(result.current.dados.confirmacao.email).toBe(EMAIL_GOOGLE);
    expect(textoDoEstado(result.current.dados.confirmacao)).not.toContain(
      ID_TOKEN,
    );
  });

  it('excluir com Google manda só {idTokenGoogle} e encerra a sessão; o token não fica em cache', async () => {
    const provedores = autenticadoComGoogle();
    provedores.fetch.responder('POST /contas/eu/exclusao', { status: 204 });
    const { result } = await montar(useTela, provedores);
    await act(async () => {
      await result.current.dados.confirmacao.confirmar();
    });

    await act(async () => {
      const confirmacao = result.current.dados.confirmacao.usar();
      expect(confirmacao).toEqual({ idTokenGoogle: ID_TOKEN });
      if (confirmacao !== null) {
        await result.current.dados.exclusao.mutateAsync(confirmacao);
      }
    });

    expect(provedores.fetch.requisicoes[0]).toMatchObject({
      metodo: 'POST',
      caminho: '/contas/eu/exclusao',
      corpo: { idTokenGoogle: ID_TOKEN },
      cabecalhos: { authorization: `Bearer ${TOKEN}` },
    });
    expect(provedores.fetch.requisicoes[0]?.url).not.toContain(ID_TOKEN);
    expect(result.current.sessao.status).toBe('anonimo');
    expect(provedores.armazenamento.atual()).toBeNull();
    expect(provedores.armazenamento.metodoAtual()).toBeNull();
    await esperarCacheDeMutacoesVazio(provedores);
    expect(textoDosCaches(provedores)).not.toContain(ID_TOKEN);
  });

  it('o token vale um pedido só: depois de usar, a situação volta a pendente e usar dá null', async () => {
    const provedores = autenticadoComGoogle();
    const { result } = await montar(useTela, provedores);
    expect(result.current.dados.confirmacao.usar()).toBeNull();
    await act(async () => {
      await result.current.dados.confirmacao.confirmar();
    });

    let primeira: unknown;
    let segunda: unknown;
    await act(async () => {
      primeira = result.current.dados.confirmacao.usar();
      segunda = result.current.dados.confirmacao.usar();
    });

    expect(primeira).toEqual({ idTokenGoogle: ID_TOKEN });
    expect(segunda).toBeNull();
    expect(result.current.dados.confirmacao.situacao).toBe('pendente');
    expect(result.current.dados.confirmacao.email).toBeUndefined();
  });

  it('403 google_nao_confere vira a chave google_nao_confere e a sessão continua (nunca 401)', async () => {
    const provedores = autenticadoComGoogle();
    provedores.fetch.responder('POST /contas/eu/exclusao', {
      status: 403,
      corpo: { erro: 'google_nao_confere' },
    });
    const { result } = await montar(useTela, provedores);
    await act(async () => {
      await result.current.dados.confirmacao.confirmar();
    });

    let erro: unknown;
    await act(async () => {
      const confirmacao = result.current.dados.confirmacao.usar();
      erro = await result.current.dados.exclusao
        .mutateAsync(confirmacao ?? { idTokenGoogle: '' })
        .catch((e: unknown) => e);
    });

    expect(erro).toBeInstanceOf(ErroDaApi);
    expect(chaveDoErro(erro, 'nenhum').geral).toBe('google_nao_confere');
    expect(result.current.sessao.status).toBe('autenticado');
    expect(provedores.armazenamento.atual()).toBe(TOKEN);
    expect(provedores.armazenamento.metodoAtual()).toBe('google');
    await act(async () => {
      result.current.dados.exclusao.reset();
    });
    await esperarCacheDeMutacoesVazio(provedores);
  });

  it('exportar com Google manda só {idTokenGoogle}, compartilha e não deixa o token no cache', async () => {
    const provedores = autenticadoComGoogle();
    provedores.fetch.responder('POST /contas/eu/exportacao', {
      corpo: EXPORTACAO,
    });
    const { result } = await montar(useTela, provedores);
    await act(async () => {
      await result.current.dados.confirmacao.confirmar();
    });

    let resultado: ResultadoDaExportacao | undefined;
    await act(async () => {
      const confirmacao = result.current.dados.confirmacao.usar();
      if (confirmacao !== null) {
        resultado = await result.current.dados.exportacao.exportar(confirmacao);
      }
    });

    expect(resultado).toEqual({ tipo: 'compartilhado' });
    expect(provedores.fetch.requisicoes[0]?.corpo).toEqual({
      idTokenGoogle: ID_TOKEN,
    });
    await esperarCacheDeMutacoesVazio(provedores);
    expect(textoDosCaches(provedores)).not.toContain(ID_TOKEN);
  });

  it.each([
    [{ tipo: 'cancelado' } as const, undefined],
    [{ tipo: 'falha' } as const, 'google_indisponivel'],
    [{ tipo: 'sem_play_services' } as const, 'sem_play_services'],
  ])(
    'a escolha devolve %j: volta a pendente com erro %j e sem token',
    async (doGoogle, chave) => {
      const provedores = autenticadoComGoogle();
      provedores.google.responder(doGoogle);
      const { result } = await montar(useTela, provedores);

      await act(async () => {
        await result.current.dados.confirmacao.confirmar();
      });

      expect(result.current.dados.confirmacao.situacao).toBe('pendente');
      expect(result.current.dados.confirmacao.erro).toBe(chave);
      expect(result.current.dados.confirmacao.usar()).toBeNull();
    },
  );

  it('confirmar de novo troca o token anterior; toque duplo abre a escolha uma vez', async () => {
    const provedores = autenticadoComGoogle();
    provedores.google.responder(
      sucessoDoGoogle('id-token-antigo', EMAIL_GOOGLE),
    );
    const { result } = await montar(useTela, provedores);
    await act(async () => {
      await result.current.dados.confirmacao.confirmar();
    });

    await act(async () => {
      await Promise.all([
        result.current.dados.confirmacao.confirmar(),
        result.current.dados.confirmacao.confirmar(),
      ]);
    });

    expect(provedores.google.chamadas()).toBe(2);
    expect(result.current.dados.confirmacao.usar()).toEqual({
      idTokenGoogle: ID_TOKEN,
    });
  });

  it('sem o Google neste aparelho, disponivel é false (a tela mostra que está indisponível)', async () => {
    const provedores = autenticadoComGoogle(
      criarLoginGoogleFalso({ disponivel: false }),
    );
    const { result } = await montar(useTela, provedores);

    expect(result.current.dados.confirmacao.disponivel).toBe(false);
  });

  it('a exclusão e a exportação com senha continuam como antes (string)', async () => {
    const provedores = autenticado();
    provedores.fetch
      .responder('POST /contas/eu/exportacao', { corpo: EXPORTACAO })
      .responder('POST /contas/eu/exclusao', { status: 204 });
    const { result } = await montar(useTela, provedores);
    expect(result.current.sessao.metodo()).toBe('senha');

    await act(async () => {
      await result.current.dados.exportacao.exportar(SENHA);
      await result.current.dados.exclusao.mutateAsync(SENHA);
    });

    expect(provedores.fetch.requisicoes.map((r) => r.corpo)).toEqual([
      { senha: SENHA },
      { senha: SENHA },
    ]);
  });
});
