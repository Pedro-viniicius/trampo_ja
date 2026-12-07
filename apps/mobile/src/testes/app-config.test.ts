import type { ConfigContext } from 'expo/config';
import configDoApp, {
  type AmbienteDoBuild,
  BUILD_DE_PRODUCAO,
  conferirUrlDeProducao,
  PLUGIN_DO_GOOGLE,
  pluginDoGoogle,
} from '../../app.config';
import { configDoGoogle, urlDaApi } from '../api/config';

// O app não tem @types/node: tipa só o que este teste usa (roda em Node no jest).
declare const __dirname: string;
const { join } = require('node:path') as {
  join(...partes: string[]): string;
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
    expect(configDoApp(ctx, producao('https://api.exemplo.com'))).toBe(
      ctx.config,
    );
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
      expect(configDoApp(contexto())).toEqual(appJson.expo);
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

      process.env.EXPO_PUBLIC_API_URL = 'https://api.exemplo.com';
      expect(ler().exp).toMatchObject(appJson.expo as Record<string, unknown>);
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
    const resultado = configDoApp(contexto(), {
      ...producao('https://api.exemplo.com'),
      EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: ID_IOS,
    });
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
