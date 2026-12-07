import type { ConfigContext } from 'expo/config';
import configDoApp, {
  type AmbienteDoBuild,
  ARQUIVO_DOS_TEXTOS_LEGAIS,
  BUILD_DE_PRODUCAO,
  conferirTextosLegais,
  conferirUrlDeProducao,
  lerTextosLegaisDoDisco,
  PLUGIN_DO_GOOGLE,
  pluginDoGoogle,
} from '../../app.config';
import { configDoGoogle, urlDaApi } from '../api/config';

// O app não tem @types/node: tipa só o que este teste usa (roda em Node no jest).
declare const __dirname: string;
const { join } = require('node:path') as {
  join(...partes: string[]): string;
};
const { readFileSync } = require('node:fs') as {
  readFileSync(caminho: string, codificacao: 'utf8'): string;
};

const RAIZ_DO_APP = join(__dirname, '../..');
const appJson = require('../../app.json') as {
  expo: ConfigContext['config'];
};
const pacote = require('../../package.json') as {
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
};

const contexto = (): ConfigContext => ({
  projectRoot: RAIZ_DO_APP,
  staticConfigPath: join(RAIZ_DO_APP, 'app.json'),
  packageJsonPath: join(RAIZ_DO_APP, 'package.json'),
  config: { ...appJson.expo },
});

const producao = (url?: string): AmbienteDoBuild => ({
  TRAMPOJA_BUILD: BUILD_DE_PRODUCAO,
  EXPO_PUBLIC_API_URL: url,
});

/** O `src/textos/legal.ts` de hoje, como o build de produção o lê. */
const TEXTOS_LEGAIS_ATUAIS = readFileSync(
  join(RAIZ_DO_APP, ARQUIVO_DOS_TEXTOS_LEGAIS),
  'utf8',
);

/** Marcadores de dado do dono no formato dos textos legais. */
const MARCADOR = /\[[A-ZÀ-Ý0-9][A-ZÀ-Ý0-9 /-]*\]/g;

/**
 * Os mesmos textos depois da revisão jurídica: `rascunho: false` e os
 * marcadores preenchidos (valores fictícios).
 */
const TEXTOS_LEGAIS_FINAIS = TEXTOS_LEGAIS_ATUAIS.replace(
  /rascunho: true/g,
  'rascunho: false',
).replace(MARCADOR, 'Preenchido pelo dono');

/** Leitor dos textos legais que devolve a versão final. */
const lerFinais = () => TEXTOS_LEGAIS_FINAIS;

/** Mensagem do erro lançado por `executar`, ou `undefined` se não lançou. */
function erroDe(executar: () => unknown): string | undefined {
  try {
    executar();
    return undefined;
  } catch (erro) {
    return erro instanceof Error ? erro.message : String(erro);
  }
}

// Valores fictícios. Cada um traz um host reconhecível, para provar que a
// mensagem de erro não o repete.
const RECUSADAS = [
  'http://10.0.0.2:3000',
  'http://192.168.0.10:3000/api',
  'HTTP://servidor-http.exemplo.com',
  'ftp://servidor-ftp.exemplo.com',
  'https://api.exemplo.com?segredo=1',
  'https://api.exemplo.com#frag',
  'https://api exemplo.com',
  'api.exemplo.com',
  // CA68: usuário e senha na URL iriam para o bundle; host e porta vazios.
  'https://usuario-sentinela:senha-sentinela@api.exemplo.com',
  'https://usuario-sentinela@api.exemplo.com',
  'https://:3000',
  'https://:3000/v1',
  'https://api.exemplo.com:',
  'https://api.exemplo.com:99999',
  'https://api.exemplo.com:65536',
  'https://api.exemplo.com:0',
  'https://api.exemplo.com:443:443',
];

const ACEITAS = [
  'https://api.exemplo.com',
  'https://api.exemplo.com/',
  'https://api.exemplo.com:8443/v1',
  'HTTPS://API.EXEMPLO.COM',
  '  https://api.exemplo.com  ',
  'https://api.exemplo.com:1',
  'https://api.exemplo.com:65535/v1',
];

describe('app.config.ts (CA53)', () => {
  it('sem TRAMPOJA_BUILD, devolve o app.json como veio e não confere a URL', () => {
    for (const env of [
      {},
      { EXPO_PUBLIC_API_URL: 'http://10.0.0.2:3000' },
      { EXPO_PUBLIC_API_URL: '' },
      { TRAMPOJA_BUILD: '', EXPO_PUBLIC_API_URL: 'http://10.0.0.2:3000' },
      { TRAMPOJA_BUILD: 'dev', EXPO_PUBLIC_API_URL: 'http://10.0.0.2:3000' },
    ] satisfies AmbienteDoBuild[]) {
      const ctx = contexto();
      expect(configDoApp(ctx, env)).toBe(ctx.config);
    }
    expect(configDoApp(contexto(), {})).toEqual(appJson.expo);
  });

  it('no build de produção, URL em http lança e em https devolve o app.json', () => {
    expect(() =>
      configDoApp(contexto(), producao('http://10.0.0.2:3000')),
    ).toThrow('EXPO_PUBLIC_API_URL precisa usar https://');

    const ctx = contexto();
    expect(
      configDoApp(ctx, producao('https://api.exemplo.com'), lerFinais),
    ).toBe(ctx.config);
  });

  it('no build de produção, URL ausente ou vazia lança', () => {
    for (const url of [undefined, '', '   ']) {
      expect(() => configDoApp(contexto(), producao(url))).toThrow(
        'defina EXPO_PUBLIC_API_URL',
      );
    }
  });

  it.each(RECUSADAS)('%j é recusada sem o valor na mensagem', (url) => {
    const mensagem = erroDe(() => configDoApp(contexto(), producao(url)));

    expect(mensagem).toMatch(/^build:producao: .*EXPO_PUBLIC_API_URL/);
    const host = url.replace(/^\w+:\/\//, '').replace(/[:/?#].*$/, '');
    expect(mensagem).not.toContain(url.trim());
    if (host !== '') {
      expect(mensagem?.toLowerCase()).not.toContain(host.toLowerCase());
    }
  });

  it('URL com usuário e senha é recusada sem repetir nenhuma das partes (CA68)', () => {
    const url = 'https://usuario-sentinela:senha-sentinela@api.exemplo.com';
    const doBuild = erroDe(() => configDoApp(contexto(), producao(url)));
    // Em desenvolvimento o app aceita http, mas não usuário e senha.
    const doApp = erroDe(() =>
      urlDaApi({ EXPO_PUBLIC_API_URL: url.replace('https', 'http') }, true),
    );

    expect(doBuild).toMatch(/^build:producao: EXPO_PUBLIC_API_URL inválida/);
    expect(doApp).toMatch(/^EXPO_PUBLIC_API_URL inválida/);
    for (const mensagem of [doBuild, doApp]) {
      for (const parte of ['usuario-sentinela', 'senha-sentinela', 'exemplo']) {
        expect(mensagem).not.toContain(parte);
      }
    }
  });

  it('host vazio e porta fora de 1 a 65535 também são recusados em desenvolvimento (CA68)', () => {
    for (const url of [
      'http://:3000',
      'http://usuario-sentinela@10.0.0.2:3000',
      'http://10.0.0.2:99999',
      'http://10.0.0.2:0',
    ]) {
      expect({
        url,
        mensagem: erroDe(() => urlDaApi({ EXPO_PUBLIC_API_URL: url }, true)),
      }).toEqual({ url, mensagem: expect.stringMatching(/inválida/) });
    }
    expect(
      urlDaApi({ EXPO_PUBLIC_API_URL: 'http://10.0.0.2:3000' }, true),
    ).toBe('http://10.0.0.2:3000');
  });

  it.each(ACEITAS)('%j é aceita', (url) => {
    expect(erroDe(() => conferirUrlDeProducao(url))).toBeUndefined();
  });

  it('a regra repetida concorda com urlDaApi(env, false) de src/api/config.ts', () => {
    for (const url of [...RECUSADAS, ...ACEITAS, '', '   ']) {
      const doBuild = erroDe(() => conferirUrlDeProducao(url));
      const doApp = erroDe(() => urlDaApi({ EXPO_PUBLIC_API_URL: url }, false));
      expect({ url, recusadaNoBuild: doBuild !== undefined }).toEqual({
        url,
        recusadaNoBuild: doApp !== undefined,
      });
    }
  });

  describe('com o ambiente do processo', () => {
    const antes = {
      TRAMPOJA_BUILD: process.env.TRAMPOJA_BUILD,
      EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
      EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID:
        process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    };
    beforeEach(() => {
      // O ambiente de quem roda os testes pode ter o ID iOS do Google.
      delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    });
    afterEach(() => {
      for (const [chave, valor] of Object.entries(antes)) {
        if (valor === undefined) {
          delete process.env[chave];
        } else {
          process.env[chave] = valor;
        }
      }
    });

    it('sem env explícito, lê process.env', () => {
      process.env.TRAMPOJA_BUILD = BUILD_DE_PRODUCAO;
      process.env.EXPO_PUBLIC_API_URL = 'http://10.0.0.2:3000';
      expect(() => configDoApp(contexto())).toThrow('https://');

      process.env.EXPO_PUBLIC_API_URL = 'https://api.exemplo.com';
      expect(configDoApp(contexto(), undefined, lerFinais)).toEqual(
        appJson.expo,
      );
    });

    // O mesmo caminho do `expo export`: o getConfig do Expo acha o
    // app.config.ts, transpila e o chama com o app.json em `config`.
    it('o getConfig do Expo usa este arquivo sobre o app.json', () => {
      const { getConfig } = require('expo/config') as {
        getConfig(
          raiz: string,
          opcoes: { skipSDKVersionRequirement: boolean },
        ): { exp: Record<string, unknown>; dynamicConfigPath: string | null };
      };
      const ler = () =>
        getConfig(RAIZ_DO_APP, { skipSDKVersionRequirement: true });

      delete process.env.TRAMPOJA_BUILD;
      process.env.EXPO_PUBLIC_API_URL = 'http://10.0.0.2:3000';
      const lido = ler();
      expect(lido.dynamicConfigPath).toBe(join(RAIZ_DO_APP, 'app.config.ts'));
      expect(lido.exp).toMatchObject(appJson.expo as Record<string, unknown>);

      process.env.TRAMPOJA_BUILD = BUILD_DE_PRODUCAO;
      const mensagem = erroDe(ler);
      expect(mensagem).toContain('EXPO_PUBLIC_API_URL precisa usar https://');
      expect(mensagem).not.toContain('10.0.0.2');

      // Com a URL certa, o build de produção para nos textos legais, que
      // seguem como rascunho até a revisão jurídica (CA14).
      process.env.EXPO_PUBLIC_API_URL = 'https://api.exemplo.com';
      expect(erroDe(ler)).toContain(
        `os textos legais (${ARQUIVO_DOS_TEXTOS_LEGAIS}) ainda são rascunho`,
      );
    });

    it('o getConfig do Expo acrescenta o plugin do Google com o ID iOS do ambiente (D84)', () => {
      const { getConfig } = require('expo/config') as {
        getConfig(
          raiz: string,
          opcoes: { skipSDKVersionRequirement: boolean },
        ): { exp: { plugins?: unknown[] } };
      };
      delete process.env.TRAMPOJA_BUILD;
      process.env.EXPO_PUBLIC_API_URL = 'http://10.0.0.2:3000';

      const semId = getConfig(RAIZ_DO_APP, { skipSDKVersionRequirement: true });
      expect(JSON.stringify(semId.exp.plugins)).not.toContain(PLUGIN_DO_GOOGLE);

      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = ID_IOS;
      const comId = getConfig(RAIZ_DO_APP, { skipSDKVersionRequirement: true });
      expect(comId.exp.plugins).toContainEqual([
        PLUGIN_DO_GOOGLE,
        { iosUrlScheme: ESQUEMA_IOS },
      ]);
    });
  });

  it('build:producao é o build comum com TRAMPOJA_BUILD=producao', () => {
    expect(pacote.scripts.build).toMatch(/^expo export /);
    // Sem limpar o cache, o Metro reaproveita a URL embutida no build anterior.
    expect(pacote.scripts.build).toMatch(/\s--clear(\s|$)/);
    expect(pacote.scripts['build:producao']).toBe(
      `TRAMPOJA_BUILD=${BUILD_DE_PRODUCAO} ${pacote.scripts.build}`,
    );
  });
});

// Valores fictícios no formato de um client ID do Google.
const ID_IOS =
  '123456789012-abcdef0123456789abcdef0123456789.apps.googleusercontent.com';
const ESQUEMA_IOS =
  'com.googleusercontent.apps.123456789012-abcdef0123456789abcdef0123456789';

describe('app.config.ts: login com Google (D83, D84, CA106)', () => {
  it('o app tem os identificadores da loja br.com.trampoja.app (D83)', () => {
    const expo = appJson.expo as {
      android?: { package?: string };
      ios?: { bundleIdentifier?: string };
    };
    expect(expo.android?.package).toBe('br.com.trampoja.app');
    expect(expo.ios?.bundleIdentifier).toBe('br.com.trampoja.app');
  });

  it('sem o ID iOS (ausente, vazio ou só espaços), o plugin do Google não entra', () => {
    for (const id of [undefined, '', '   ']) {
      const ctx = contexto();
      const resultado = configDoApp(ctx, {
        EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: id,
      });
      expect(resultado).toBe(ctx.config);
      expect(JSON.stringify(resultado.plugins)).not.toContain(PLUGIN_DO_GOOGLE);
      expect(pluginDoGoogle(id)).toBeNull();
    }
  });

  it('com o ID iOS, acrescenta o plugin com iosUrlScheme invertido, sem mudar o resto', () => {
    const ctx = contexto();
    const resultado = configDoApp(ctx, {
      EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: `  ${ID_IOS}  `,
    });

    expect(resultado.plugins).toEqual([
      ...(appJson.expo.plugins ?? []),
      [PLUGIN_DO_GOOGLE, { iosUrlScheme: ESQUEMA_IOS }],
    ]);
    const { plugins: _semPlugins, ...resto } = resultado;
    const { plugins: _semPluginsDoJson, ...restoDoJson } = appJson.expo;
    expect(resto).toEqual(restoDoJson);
    // O app.json lido não é alterado.
    expect(ctx.config.plugins).toEqual(appJson.expo.plugins);
  });

  it('o plugin do Google também entra no build de produção com URL https', () => {
    const resultado = configDoApp(
      contexto(),
      {
        ...producao('https://api.exemplo.com'),
        EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: ID_IOS,
      },
      lerFinais,
    );
    expect(resultado.plugins).toContainEqual([
      PLUGIN_DO_GOOGLE,
      { iosUrlScheme: ESQUEMA_IOS },
    ]);
  });

  it.each([
    'id-sentinela',
    '123456789012-abc.apps.googleusercontent.com.exemplo.com',
    'https://123456789012-abc.apps.googleusercontent.com',
    '123456789012-ABC.apps.googleusercontent.com',
    'com.googleusercontent.apps.123456789012-abc',
    '-abc.apps.googleusercontent.com',
  ])('ID iOS fora do formato (%j) lança sem repetir o valor', (id) => {
    const mensagem = erroDe(() =>
      configDoApp(contexto(), { EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: id }),
    );
    expect(mensagem).toMatch(
      /^app\.config: EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID inválido/,
    );
    expect(mensagem).not.toContain(id);
    expect(mensagem).not.toContain('sentinela');
    // O app recusa o mesmo valor (o botão some, sem quebrar).
    expect(
      configDoGoogle(
        {
          EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: ID_IOS,
          EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: id,
        },
        'ios',
      ),
    ).toBeNull();
  });

  it('o formato do ID iOS concorda com configDoGoogle de src/api/config.ts', () => {
    expect(
      configDoGoogle(
        {
          EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: ID_IOS,
          EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: ID_IOS,
        },
        'ios',
      ),
    ).not.toBeNull();
    expect(pluginDoGoogle(ID_IOS)).not.toBeNull();
  });

  it('as dependências do Google têm versão exata (D76, CA110)', () => {
    expect(
      pacote.dependencies['@react-native-google-signin/google-signin'],
    ).toBe('17.0.0');
    expect(pacote.dependencies['expo-dev-client']).toBe('58.0.21');
  });
});

describe('app.config.ts: textos legais no build de produção (CA14, S-D1)', () => {
  const MENSAGEM_DE_RASCUNHO = `build:producao: os textos legais (${ARQUIVO_DOS_TEXTOS_LEGAIS}) ainda são rascunho`;
  const MENSAGEM_DE_MARCADOR = `build:producao: os textos legais (${ARQUIVO_DOS_TEXTOS_LEGAIS}) ainda têm trechos a preencher entre colchetes`;

  it('os textos de hoje (rascunho com marcadores) travam o build de produção', () => {
    expect(TEXTOS_LEGAIS_ATUAIS).toContain('rascunho: true');
    expect(
      erroDe(() => conferirTextosLegais(TEXTOS_LEGAIS_ATUAIS))?.startsWith(
        MENSAGEM_DE_RASCUNHO,
      ),
    ).toBe(true);
    expect(
      erroDe(() =>
        configDoApp(contexto(), producao('https://api.exemplo.com')),
      ),
    ).toContain(MENSAGEM_DE_RASCUNHO);
  });

  it('os mesmos textos sem rascunho e sem marcadores passam', () => {
    expect(TEXTOS_LEGAIS_FINAIS).not.toContain('rascunho: true');
    expect(TEXTOS_LEGAIS_FINAIS).toContain('rascunho: false');
    expect(erroDe(() => conferirTextosLegais(TEXTOS_LEGAIS_FINAIS))).toBe(
      undefined,
    );
  });

  it('sem rascunho, mas com um marcador sobrando, trava e cita o marcador', () => {
    const marcadores = new Set(TEXTOS_LEGAIS_ATUAIS.match(MARCADOR));
    expect(marcadores).toEqual(
      new Set([
        '[NOME DO CONTROLADOR]',
        '[CPF/CNPJ]',
        '[E-MAIL DE CONTATO]',
        '[ENDEREÇO DE HOSPEDAGEM]',
        '[PRAZO E FORMA DE GUARDA DOS REGISTROS DE ACESSO]',
        '[PRAZO DE CÓPIAS DE SEGURANÇA]',
        '[FORO]',
      ]),
    );
    for (const marcador of marcadores) {
      const conteudo = TEXTOS_LEGAIS_FINAIS.replace(
        'Preenchido pelo dono',
        marcador,
      );
      expect({
        marcador,
        mensagem: erroDe(() => conferirTextosLegais(conteudo)),
      }).toEqual({
        marcador,
        mensagem: expect.stringContaining(
          `${MENSAGEM_DE_MARCADOR}, como ${marcador}`,
        ),
      });
    }
  });

  it.each([
    ['rascunho: true', '  rascunho: true,\n'],
    ['outro valor que não false', '  rascunho: !false,\n'],
    ['uma variável', '  rascunho: ehRascunho,\n'],
  ])(
    'um documento com %s trava, mesmo com os outros em false',
    (_caso, campo) => {
      const conteudo = `${TEXTOS_LEGAIS_FINAIS}\nexport const outro = {\n${campo}};\n`;
      expect(erroDe(() => conferirTextosLegais(conteudo))).toContain(
        MENSAGEM_DE_RASCUNHO,
      );
    },
  );

  it('sem nenhum campo rascunho (arquivo mudou de formato), trava (falha fechada)', () => {
    for (const conteudo of [
      '',
      'export type D = { readonly rascunho: boolean };',
    ]) {
      expect(erroDe(() => conferirTextosLegais(conteudo))).toContain(
        MENSAGEM_DE_RASCUNHO,
      );
    }
  });

  it('colchetes de código (listas, índices) não contam como marcador', () => {
    const conteudo =
      "const d = { rascunho: false, secoes: [], a: lista[0], b: x['chave'], c: '[ok]' };";
    expect(erroDe(() => conferirTextosLegais(conteudo))).toBeUndefined();
  });

  it('sem conseguir ler o arquivo, trava com mensagem clara', () => {
    expect(
      erroDe(() => lerTextosLegaisDoDisco(join(RAIZ_DO_APP, 'nao-existe'))),
    ).toBe(
      `build:producao: não consegui ler ${ARQUIVO_DOS_TEXTOS_LEGAIS} para conferir os textos legais`,
    );
    expect(lerTextosLegaisDoDisco(RAIZ_DO_APP)).toBe(TEXTOS_LEGAIS_ATUAIS);
  });

  it('fora do build de produção, os textos legais nem são lidos', () => {
    const leitor = jest.fn(() => TEXTOS_LEGAIS_ATUAIS);
    for (const env of [
      {},
      { TRAMPOJA_BUILD: 'dev', EXPO_PUBLIC_API_URL: 'http://10.0.0.2:3000' },
    ] satisfies AmbienteDoBuild[]) {
      const ctx = contexto();
      expect(configDoApp(ctx, env, leitor)).toBe(ctx.config);
    }
    expect(leitor).not.toHaveBeenCalled();
  });

  it('a URL é conferida antes dos textos legais', () => {
    const leitor = jest.fn(() => TEXTOS_LEGAIS_ATUAIS);
    expect(
      erroDe(() =>
        configDoApp(contexto(), producao('http://10.0.0.2:3000'), leitor),
      ),
    ).toContain('EXPO_PUBLIC_API_URL precisa usar https://');
    expect(leitor).not.toHaveBeenCalled();
  });

  it('o build de produção lê os textos da raiz do app (projectRoot)', () => {
    const leitor = jest.fn(lerFinais);
    configDoApp(contexto(), producao('https://api.exemplo.com'), leitor);
    expect(leitor).toHaveBeenCalledWith(RAIZ_DO_APP);
  });
});
