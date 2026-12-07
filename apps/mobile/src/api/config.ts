import { Platform } from 'react-native';

/** Variáveis de ambiente que o app lê. */
export interface AmbienteDaApi {
  readonly EXPO_PUBLIC_API_URL?: string;
}

/**
 * Esquema, host não vazio, porta opcional e caminho opcional, sem query nem
 * fragmento. O host não aceita `@` nem `:`: usuário e senha na URL
 * (`https://u:p@host`) iriam embutidos no bundle (CA68). A porta é o grupo 1.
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
 * URL base da API, sem barra final.
 *
 * - Vem de `EXPO_PUBLIC_API_URL` (`apps/mobile/.env`, ver `.env.example`).
 * - Fora de `__DEV__`, exige `https://`: HTTP só na rede local, em
 *   desenvolvimento.
 * - Recusa usuário e senha na URL, host vazio e porta fora de 1 a 65535.
 * - Lança `Error` com mensagem fixa (sem o valor) se faltar ou for inválida.
 *
 * O padrão do parâmetro cita `process.env.EXPO_PUBLIC_API_URL` por extenso de
 * propósito: o Babel do Expo só embute no bundle o acesso estático
 * (`process.env.EXPO_PUBLIC_X`). Passar `process.env` inteiro deixaria a URL
 * vazia no build de produção.
 */
export function urlDaApi(
  env: AmbienteDaApi = {
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  },
  dev: boolean = __DEV__,
): string {
  const valor = env.EXPO_PUBLIC_API_URL?.trim() ?? '';
  if (valor === '') {
    throw new Error(
      'EXPO_PUBLIC_API_URL não definida: copie apps/mobile/.env.example para apps/mobile/.env',
    );
  }
  if (!ehUrlValida(valor)) {
    throw new Error(
      'EXPO_PUBLIC_API_URL inválida: use http(s)://host[:porta], sem usuário, senha nem query',
    );
  }
  if (!dev && !/^https:\/\//i.test(valor)) {
    throw new Error(
      'EXPO_PUBLIC_API_URL precisa usar https:// fora de desenvolvimento',
    );
  }
  return valor.replace(/\/+$/, '');
}

/** Variáveis do login com Google que o app lê (D76). Não são segredo. */
export interface AmbienteDoGoogle {
  readonly EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?: string;
  readonly EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?: string;
}

/** Configuração do login com Google para o SDK nativo. */
export interface ConfigDoGoogle {
  /** Client ID do tipo "Aplicativo da Web": o `aud` do ID token. */
  readonly webClientId: string;
  /** Client ID do tipo iOS; só existe no iOS. */
  readonly iosClientId?: string;
}

/**
 * Client ID do Google: `<número>-<id>.apps.googleusercontent.com`, o mesmo
 * formato que a API aceita em `GOOGLE_CLIENT_IDS` (e que o `app.config.ts`
 * confere no ID iOS).
 */
const FORMATO_DO_CLIENT_ID = /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/;

/** O valor aparado, se está no formato de client ID; senão, `null`. */
function clientIdValido(valor: string | undefined): string | null {
  const aparado = valor?.trim() ?? '';
  return FORMATO_DO_CLIENT_ID.test(aparado) ? aparado : null;
}

/**
 * Configuração do login com Google, ou `null` quando ele não está
 * configurado neste build (CA106: o botão não aparece, e nada quebra):
 *
 * - sem `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, ou com ele fora do formato;
 * - no iOS, também sem `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` válido (D84: o
 *   build iOS sai sem ele até existir o Sign in with Apple).
 *
 * Nunca lança nem repete o valor. Como em `urlDaApi`, o padrão cita cada
 * variável por extenso: o Babel do Expo só embute o acesso estático.
 */
export function configDoGoogle(
  env: AmbienteDoGoogle = {
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID:
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID:
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  },
  plataforma: string = Platform.OS,
): ConfigDoGoogle | null {
  const webClientId = clientIdValido(env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);
  if (webClientId === null) {
    return null;
  }
  if (plataforma !== 'ios') {
    return { webClientId };
  }
  const iosClientId = clientIdValido(env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  return iosClientId === null ? null : { webClientId, iosClientId };
}
