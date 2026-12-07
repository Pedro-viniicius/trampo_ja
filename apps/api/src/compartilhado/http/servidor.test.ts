import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CABECALHOS_DE_SEGURANCA,
  criarServidor,
  LIMITES_DO_SERVIDOR,
  OPCOES_DO_AJV,
} from './servidor.js';

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

/** Servidor com uma rota que devolve o que o handler recebeu após o schema. */
function servidorQueEcoa(): FastifyInstance {
  app = criarServidor({ logger: false });
  app.post(
    '/eco',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            titulo: { type: 'string' },
            valorCentavos: { type: 'integer' },
            habilidades: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
    async (requisicao) => ({ recebido: requisicao.body }),
  );
  app.get(
    '/eco',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: { texto: { type: 'string' }, limite: { type: 'string' } },
        },
      },
    },
    async (requisicao) => ({ recebido: requisicao.query }),
  );
  return app;
}

async function enviar(corpo: unknown) {
  const resposta = await servidorQueEcoa().inject({
    method: 'POST',
    url: '/eco',
    payload: corpo as Record<string, unknown>,
  });
  return { status: resposta.statusCode, corpo: resposta.json() };
}

describe('criarServidor — validação dos schemas (Ajv)', () => {
  it('não converte tipos e mantém allErrors desligado', () => {
    expect(OPCOES_DO_AJV).toEqual({
      coerceTypes: false,
      removeAdditional: true,
      allErrors: false,
    });
  });

  it.each([
    ['número', 123],
    ['booleano', true],
    ['null', null],
    ['lista', ['um título']],
    ['objeto', { a: 1 }],
  ])(
    'Dado %s num campo string, então responde 400 sem converter',
    async (_nome, valor) => {
      expect(await enviar({ titulo: valor })).toEqual({
        status: 400,
        corpo: {
          erro: 'dados_invalidos',
          campos: [{ campo: 'titulo', motivo: 'invalido' }],
        },
      });
    },
  );

  it('Dado texto numérico num campo inteiro, então responde 400 sem converter', async () => {
    expect(await enviar({ valorCentavos: '1500' })).toEqual({
      status: 400,
      corpo: {
        erro: 'dados_invalidos',
        campos: [{ campo: 'valorCentavos', motivo: 'invalido' }],
      },
    });
  });

  it('Dado um texto solto num campo lista, então responde 400 sem embrulhar em lista', async () => {
    expect(await enviar({ habilidades: 'solda' })).toEqual({
      status: 400,
      corpo: {
        erro: 'dados_invalidos',
        campos: [{ campo: 'habilidades', motivo: 'invalido' }],
      },
    });
  });

  it('Dado tipos certos, então o handler recebe os valores como vieram', async () => {
    expect(
      await enviar({
        titulo: 'Pintar muro',
        valorCentavos: 1500,
        habilidades: ['pintura'],
      }),
    ).toEqual({
      status: 200,
      corpo: {
        recebido: {
          titulo: 'Pintar muro',
          valorCentavos: 1500,
          habilidades: ['pintura'],
        },
      },
    });
  });

  it('Dado chave fora do schema com additionalProperties false, então ela é descartada antes do handler', async () => {
    expect(
      await enviar({ titulo: 'Pintar muro', autor: 'outra', status: 'x' }),
    ).toEqual({ status: 200, corpo: { recebido: { titulo: 'Pintar muro' } } });
  });

  it('Dado a querystring, então os valores chegam como texto (ex.: limite=5)', async () => {
    const resposta = await servidorQueEcoa().inject({
      method: 'GET',
      url: '/eco?texto=pintor&limite=5',
    });

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toEqual({
      recebido: { texto: 'pintor', limite: '5' },
    });
  });

  it('Dado um parâmetro repetido na querystring de um campo string, então responde 400', async () => {
    const resposta = await servidorQueEcoa().inject({
      method: 'GET',
      url: '/eco?texto=a&texto=b',
    });

    expect(resposta.statusCode).toBe(400);
    expect(resposta.json()).toEqual({
      erro: 'dados_invalidos',
      campos: [{ campo: 'texto', motivo: 'invalido' }],
    });
  });
});

describe('criarServidor — trustProxy (S1)', () => {
  async function ipVisto(
    trustProxy: string | boolean | undefined,
    remoteAddress: string,
  ): Promise<string> {
    app = criarServidor({
      logger: false,
      ...(trustProxy !== undefined ? { trustProxy } : {}),
    });
    app.get('/ip', async (requisicao) => ({ ip: requisicao.ip }));
    const resposta = await app.inject({
      method: 'GET',
      url: '/ip',
      remoteAddress,
      headers: { 'x-forwarded-for': '198.51.100.7' },
    });
    await app.close();
    app = undefined;
    return resposta.json().ip;
  }

  it('desligado por padrão: ignora X-Forwarded-For e usa o IP da conexão', async () => {
    expect(await ipVisto(undefined, '203.0.113.10')).toBe('203.0.113.10');
    expect(await ipVisto(false, '203.0.113.10')).toBe('203.0.113.10');
  });

  it('com a lista de proxies, só confia no X-Forwarded-For vindo deles', async () => {
    const proxies = '10.0.0.1,10.0.1.0/24';
    expect(await ipVisto(proxies, '10.0.1.5')).toBe('198.51.100.7');
    expect(await ipVisto(proxies, '203.0.113.10')).toBe('203.0.113.10');
  });

  it('com true, confia em qualquer origem', async () => {
    expect(await ipVisto(true, '203.0.113.10')).toBe('198.51.100.7');
  });
});

describe('criarServidor — tempos e limites do servidor HTTP (S-A1, S-B2)', () => {
  it('fixa os números do plano: nenhum tempo fica nulo (o Fastify poria requestTimeout 0)', () => {
    expect(LIMITES_DO_SERVIDOR).toEqual({
      requestTimeoutMs: 30_000,
      headersTimeoutMs: 15_000,
      connectionTimeoutMs: 60_000,
      keepAliveTimeoutMs: 72_000,
      maxConnections: 4096,
      bodyLimitBytes: 65_536,
    });
  });

  it('aplica os tempos e o teto de conexões no http.Server, com headersTimeout ≤ requestTimeout', async () => {
    app = criarServidor({ logger: false });
    app.get('/ok', async () => ({ ok: true }));
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { server } = app;

    expect(server.requestTimeout).toBe(30_000);
    expect(server.headersTimeout).toBe(15_000);
    expect(server.headersTimeout).toBeLessThanOrEqual(server.requestTimeout);
    expect(server.timeout).toBe(60_000);
    expect(server.keepAliveTimeout).toBe(72_000);
    expect(server.maxConnections).toBe(4096);
    for (const valor of [
      server.requestTimeout,
      server.headersTimeout,
      server.timeout,
      server.keepAliveTimeout,
      server.maxConnections,
    ]) {
      expect(valor).toBeGreaterThan(0);
    }
    expect(app.initialConfig.bodyLimit).toBe(65_536);
  });
});

describe('criarServidor — limite do corpo (CA4)', () => {
  function servidorComCorpo(): FastifyInstance {
    app = criarServidor({ logger: false });
    app.post('/corpo', async (requisicao) => ({
      tamanho: JSON.stringify(requisicao.body).length,
    }));
    return app;
  }

  /** JSON `{"t":"xxx…"}` com exatamente `bytes` bytes. */
  function corpoCom(bytes: number): string {
    return JSON.stringify({ t: 'x'.repeat(bytes - '{"t":""}'.length) });
  }

  it('Dado um corpo de 64 KiB, então passa', async () => {
    const resposta = await servidorComCorpo().inject({
      method: 'POST',
      url: '/corpo',
      headers: { 'content-type': 'application/json' },
      payload: corpoCom(65_536),
    });

    expect(resposta.statusCode).toBe(200);
  });

  it('Dado um corpo de 64 KiB + 1 byte, então 413 {"erro":"corpo_grande_demais"} sem chegar ao handler', async () => {
    const resposta = await servidorComCorpo().inject({
      method: 'POST',
      url: '/corpo',
      headers: { 'content-type': 'application/json' },
      payload: corpoCom(65_537),
    });

    expect(resposta.statusCode).toBe(413);
    expect(resposta.body).toBe('{"erro":"corpo_grande_demais"}');
  });
});

describe('criarServidor — URL malformada (CA3)', () => {
  const CAMINHO = '/perfis/maria@exemplo.com%E0%A4%A';

  it('Dado um caminho com percent-encoding inválido, então 400 {"erro":"requisicao_invalida"} sem ecoar o caminho nem o código do Fastify', async () => {
    app = criarServidor({ logger: false });
    app.get('/perfis/:contaId', async () => ({}));

    const resposta = await app.inject({ method: 'GET', url: CAMINHO });

    expect(resposta.statusCode).toBe(400);
    expect(resposta.body).toBe('{"erro":"requisicao_invalida"}');
    expect(resposta.body).not.toContain('maria');
    expect(resposta.body).not.toContain('FST_');
  });

  it('Dado um parâmetro de rota acima do tamanho máximo, então 414 {"erro":"requisicao_invalida"} sem ecoar o caminho', async () => {
    app = criarServidor({ logger: false });
    app.get('/perfis/:contaId', async () => ({}));

    const resposta = await app.inject({
      method: 'GET',
      url: `/perfis/maria${'x'.repeat(200)}`,
    });

    expect(resposta.statusCode).toBe(414);
    expect(resposta.body).toBe('{"erro":"requisicao_invalida"}');
  });
});

describe('criarServidor — cabeçalhos de segurança em toda resposta (CA2)', () => {
  function esperarCabecalhos(resposta: LightMyRequestResponse): void {
    expect(resposta.headers).toMatchObject({
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      'referrer-policy': 'no-referrer',
      'cross-origin-resource-policy': 'same-origin',
    });
    expect(resposta.headers).not.toHaveProperty('server');
    expect(resposta.headers).not.toHaveProperty('x-powered-by');
  }

  it('são exatamente os cinco do plano', () => {
    expect(Object.keys(CABECALHOS_DE_SEGURANCA).sort()).toEqual([
      'cache-control',
      'content-security-policy',
      'cross-origin-resource-policy',
      'referrer-policy',
      'x-content-type-options',
    ]);
  });

  function servidorCompleto(): FastifyInstance {
    app = criarServidor({ logger: false });
    app.get('/ok', async () => ({ ok: true }));
    app.get('/falha', async () => {
      throw new Error('falha interna');
    });
    app.post(
      '/schema',
      {
        schema: {
          body: {
            type: 'object',
            required: ['a'],
            properties: { a: { type: 'string' } },
          },
        },
      },
      async () => ({ ok: true }),
    );
    app.register(async (protegido) => {
      protegido.addHook('onRequest', async () => {
        throw Object.assign(new Error('sem sessão'), { statusCode: 401 });
      });
      protegido.get('/protegida', async () => ({ ok: true }));
    });
    return app;
  }

  it.each([
    ['200', 'GET', '/ok', undefined, 200],
    ['HEAD automático', 'HEAD', '/ok', undefined, 200],
    ['404 de rota inexistente', 'GET', '/nao-existe', undefined, 404],
    ['404 de método sem rota', 'DELETE', '/ok', undefined, 404],
    ['500 do tratador', 'GET', '/falha', undefined, 500],
    ['400 do schema', 'POST', '/schema', {}, 400],
    ['401 de hook que lança', 'GET', '/protegida', undefined, 401],
    ['413 do corpo grande', 'POST', '/schema', { a: 'x'.repeat(70_000) }, 413],
    ['400 de URL malformada', 'GET', '/ok%E0%A4%A', undefined, 400],
  ] as const)(
    'Dado %s, então a resposta traz os cabeçalhos de segurança',
    async (_caso, method, url, payload, status) => {
      const resposta = await servidorCompleto().inject({
        method,
        url,
        ...(payload !== undefined ? { payload } : {}),
      });

      expect(resposta.statusCode).toBe(status);
      esperarCabecalhos(resposta);
    },
  );
});
