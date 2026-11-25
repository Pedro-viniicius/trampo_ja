import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Configuração dinâmica do Expo. Devolve o `app.json` como veio (o Expo o lê
 * antes e o entrega em `config`) e, no build de produção, confere a URL da API.
 * Com `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` definido, acrescenta o plugin do
 * login com Google (D84; ver `pluginDoGoogle`).
 *
 * O script `build:producao` liga `TRAMPOJA_BUILD=producao`. Sem essa variável
 * (o `build` comum, o `start` e os testes), nada é conferido aqui: o `.env`
 * de desenvolvimento (ver `.env.example`) usa `http://` na rede local, e os
 * textos legais seguem como rascunho até a revisão jurídica (ver
 * `conferirTextosLegais`).
 */
export const BUILD_DE_PRODUCAO = 'producao';

/** Variáveis que esta configuração lê. */
export interface AmbienteDoBuild {
  readonly TRAMPOJA_BUILD?: string;
  readonly EXPO_PUBLIC_API_URL?: string;
  readonly EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?: string;
}

/** Nome do plugin de config do login com Google. */
export const PLUGIN_DO_GOOGLE = '@react-native-google-signin/google-signin';

/**
 * Client ID do Google do tipo iOS: `<número>-<id>.apps.googleusercontent.com`.
 * O grupo 1 vira o esquema de URL de retorno (`iosUrlScheme`). Mesmo formato
 * que a API aceita em `GOOGLE_CLIENT_IDS` e que `configDoGoogle` confere em
 * `src/api/config.ts` (repetido pelo mesmo motivo de `FORMATO_DA_URL`).
 */
const FORMATO_DO_CLIENT_ID_IOS =
  /^(\d+-[a-z0-9]+)\.apps\.googleusercontent\.com$/;

/**
 * Entrada do plugin do Google em `plugins`, ou `null` sem o ID iOS.
 *
 * - Sem `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (ou só com espaços): `null`. O
 *   plugin sem `iosUrlScheme` exigiria o `GoogleService-Info.plist` do
 *   Firebase, que o app não usa; no Android, o login sem Firebase não precisa
 *   de plugin. O build iOS sai sem o botão do Google (D84, CA106).
 * - Com o ID: o plugin com `iosUrlScheme` = `com.googleusercontent.apps.<id>`
 *   (o ID iOS invertido, como pede a biblioteca).
 * - ID fora do formato: lança `Error` com mensagem fixa, sem o valor.
 */
export function pluginDoGoogle(
  iosClientId: string | undefined,
): [string, { iosUrlScheme: string }] | null {
  const valor = iosClientId?.trim() ?? '';
  if (valor === '') {
    return null;
  }
  const partes = FORMATO_DO_CLIENT_ID_IOS.exec(valor);
  if (partes === null) {
    throw new Error(
      'app.config: EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID inválido, use <número>-<id>.apps.googleusercontent.com',
    );
  }
  return [
    PLUGIN_DO_GOOGLE,
    { iosUrlScheme: `com.googleusercontent.apps.${partes[1]}` },
  ];
}

/**
 * Mesma regra de `urlDaApi(env, false)` em `src/api/config.ts`: esquema, host
 * não vazio, porta opcional (grupo 1) e caminho opcional, sem query nem
 * fragmento. O host não aceita `@` nem `:`: usuário e senha
 * (`https://u:p@host`) iriam embutidos no APK (CA68).
 *
 * Repetida de propósito: o Expo CLI transpila só este arquivo, e o `import`
 * de `./src/api/config` não resolve (`Cannot find module`). O teste
 * `src/testes/app-config.test.ts` confere que as duas regras concordam.
 */
const FORMATO_DA_URL =
  /^https?:\/\/[^\s/?#@:]+(?::(\d{1,5}))?(?:\/[^\s?#]*)?$/i;

/** Maior porta TCP. */
const PORTA_MAXIMA = 65_535;

/** A URL segue `FORMATO_DA_URL` e a porta, se houver, vai de 1 a 65535. */
function ehUrlValida(valor: string): boolean {
  const partes = FORMATO_DA_URL.exec(valor);
  if (partes === null) {
    return false;
  }
  const porta = partes[1];
  return (
    porta === undefined || (Number(porta) >= 1 && Number(porta) <= PORTA_MAXIMA)
  );
}

/**
 * Lança `Error` com mensagem fixa (sem o valor) se a URL faltar, for inválida
 * (inclusive com usuário e senha, host vazio ou porta fora de 1 a 65535) ou
 * não usar `https://`.
 *
 * Na `expo export`, o Expo CLI lê esta configuração uma vez antes de carregar
 * o `.env`: por isso a URL do build de produção vem do ambiente do comando.
 */
export function conferirUrlDeProducao(url: string | undefined): void {
  const valor = url?.trim() ?? '';
  if (valor === '') {
    throw new Error(
      'build:producao: defina EXPO_PUBLIC_API_URL com https:// no ambiente do comando',
    );
  }
  if (!ehUrlValida(valor)) {
    throw new Error(
      'build:producao: EXPO_PUBLIC_API_URL inválida, use https://host[:porta], sem usuário, senha nem query',
    );
  }
  if (!/^https:\/\//i.test(valor)) {
    throw new Error(
      'build:producao: EXPO_PUBLIC_API_URL precisa usar https://',
    );
  }
}

/** Textos legais empacotados no app, relativo à raiz do app. */
export const ARQUIVO_DOS_TEXTOS_LEGAIS = 'src/textos/legal.ts';

/**
 * Marcador de dado a preencher pelo dono, como `[NOME DO CONTROLADOR]`,
 * `[CPF/CNPJ]` ou `[E-MAIL DE CONTATO]`: colchetes com três ou mais
 * maiúsculas (com acento), algarismos, espaço, `/` ou `-`. Mesma família da
 * regra de `legal.test.ts`.
 */
const MARCADOR_A_PREENCHER = /\[[A-ZÀ-Ý0-9][A-ZÀ-Ý0-9 /-]{2,}\]/;

/**
 * Valor de cada campo `rascunho:` dos documentos, sem a declaração do tipo
 * (`readonly rascunho: boolean`).
 */
const CAMPO_RASCUNHO = /\brascunho\s*:\s*([^,;\n}]+)/g;

/**
 * Lança `Error` com mensagem em pt-BR se os textos legais (o conteúdo de
 * `src/textos/legal.ts`) não puderem ir para a loja (S-D1, CA14):
 *
 * - algum documento sem `rascunho: false` (ainda `true`, outro valor ou o
 *   campo não encontrado: falha fechada);
 * - algum marcador entre colchetes ainda não preenchido.
 *
 * Lê o arquivo como texto: o Expo CLI transpila só este arquivo, e o import
 * de `./src/...` não resolve (ver `FORMATO_DA_URL`).
 */
export function conferirTextosLegais(conteudo: string): void {
  const valores = [...conteudo.matchAll(CAMPO_RASCUNHO)]
    .map((campo) => (campo[1] ?? '').trim())
    .filter((valor) => valor !== 'boolean');
  if (valores.length === 0 || valores.some((valor) => valor !== 'false')) {
    throw new Error(
      `build:producao: os textos legais (${ARQUIVO_DOS_TEXTOS_LEGAIS}) ainda são rascunho; depois da revisão jurídica, marque rascunho: false em todos os documentos e tire o aviso de RASCUNHO dos .md de docs/produto/legal`,
    );
  }
  const marcador = MARCADOR_A_PREENCHER.exec(conteudo);
  if (marcador !== null) {
    throw new Error(
      `build:producao: os textos legais (${ARQUIVO_DOS_TEXTOS_LEGAIS}) ainda têm trechos a preencher entre colchetes, como ${marcador[0]}; preencha todos antes do build de produção`,
    );
  }
}

// O app não tem @types/node: tipa só o que este arquivo usa (roda em Node no
// Expo CLI e no jest).
type LeitorDeArquivo = (raizDoApp: string) => string;

/** Lê `src/textos/legal.ts` a partir da raiz do app. */
export const lerTextosLegaisDoDisco: LeitorDeArquivo = (raizDoApp) => {
  const { readFileSync } = require('node:fs') as {
    readFileSync(caminho: string, codificacao: 'utf8'): string;
  };
  const { join } = require('node:path') as {
    join(...partes: string[]): string;
  };
  try {
    return readFileSync(join(raizDoApp, ARQUIVO_DOS_TEXTOS_LEGAIS), 'utf8');
  } catch {
    throw new Error(
      `build:producao: não consegui ler ${ARQUIVO_DOS_TEXTOS_LEGAIS} para conferir os textos legais`,
    );
  }
};

export default function configDoApp(
  { config, projectRoot }: ConfigContext,
  env: AmbienteDoBuild = {
    TRAMPOJA_BUILD: process.env.TRAMPOJA_BUILD,
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID:
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  },
  lerTextosLegais: LeitorDeArquivo = lerTextosLegaisDoDisco,
): Partial<ExpoConfig> {
  if (env.TRAMPOJA_BUILD === BUILD_DE_PRODUCAO) {
    conferirUrlDeProducao(env.EXPO_PUBLIC_API_URL);
    conferirTextosLegais(lerTextosLegais(projectRoot));
  }
  const plugin = pluginDoGoogle(env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  if (plugin === null) {
    return config;
  }
  return { ...config, plugins: [...(config.plugins ?? []), plugin] };
}
