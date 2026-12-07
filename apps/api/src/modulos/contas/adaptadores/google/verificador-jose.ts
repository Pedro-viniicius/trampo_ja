import {
  createRemoteJWKSet,
  customFetch,
  errors,
  type FetchImplementation,
  type JWTPayload,
  type JWTVerifyGetKey,
  jwtVerify,
} from 'jose';
import {
  type Relogio,
  relogioDoSistema,
} from '../../../../compartilhado/dominio/relogio.js';
import {
  ErroDeTokenGoogle,
  type IdentidadeGoogle,
  type VerificadorDeTokenGoogle,
} from '../../dominio/portas.js';

/** Única fonte das chaves públicas: a URL fixa do Google (nunca `jku`/`x5u`). */
export const URL_DAS_CHAVES_DO_GOOGLE =
  'https://www.googleapis.com/oauth2/v3/certs';

/** Os dois valores de `iss` que o Google usa nos ID tokens. */
export const EMISSORES_DO_GOOGLE = [
  'https://accounts.google.com',
  'accounts.google.com',
] as const;

/** Tolerância de relógio para `exp`, `nbf` e `iat` (CA101). */
export const TOLERANCIA_DO_RELOGIO_S = 30;

/**
 * Idade máxima do token quando quem chama não pede outra: a validade do ID
 * token do Google (1 h). Com ela, o `jose` sempre exige o `iat` e recusa o
 * `iat` no futuro, sem recusar nenhum token que o Google ainda dá por válido.
 */
export const IDADE_MAXIMA_PADRAO_S = 3600;

// Mesmo limite da coluna `identidades_externas.sub` (check da 0010).
const TAMANHO_MAXIMO_DO_SUB = 255;

/**
 * Códigos do `jose` que dizem que as chaves não puderam ser obtidas (e não
 * que o token é ruim): tempo esgotado, JWKS malformado e o erro genérico, que
 * o `jose` só lança quando a resposta do JWKS não é 200 ou não é JSON.
 */
const CODIGOS_DE_INDISPONIBILIDADE = new Set([
  'ERR_JWKS_TIMEOUT',
  'ERR_JWKS_INVALID',
  'ERR_JOSE_GENERIC',
]);

/**
 * JWKS remoto do Google com cache (10 min), espera mínima de 30 s entre duas
 * buscas por `kid` desconhecido e tempo máximo de 5 s por busca. `buscar`
 * troca o `fetch` (só nos testes, que nunca usam a rede, CA105).
 */
export function chavesRemotasDoGoogle(
  buscar?: FetchImplementation,
): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(URL_DAS_CHAVES_DO_GOOGLE), {
    timeoutDuration: 5000,
    cooldownDuration: 30_000,
    cacheMaxAge: 600_000,
    ...(buscar ? { [customFetch]: buscar } : {}),
  });
}

export interface OpcoesDoVerificadorJose {
  /** `GOOGLE_CLIENT_IDS`: os únicos `aud` aceitos. Não pode ser vazia. */
  readonly clientIds: readonly string[];
  /** Padrão: o JWKS remoto do Google (`chavesRemotasDoGoogle()`). */
  readonly chaves?: JWTVerifyGetKey;
  /** Padrão: relógio do sistema; vira o `currentDate` do `jose`. */
  readonly relogio?: Relogio;
}

/**
 * Verificador do ID token do Google com `jose` (CA101, ADR-012): assinatura
 * RS256 pelas chaves do Google, `iss` nas duas grafias, `aud` entre os
 * `clientIds`, `exp` e `iat` com 30 s de tolerância, e `sub`, `email`, `iat`
 * e `exp` presentes. `email_verified` só vale como verificado se for o
 * booleano `true`.
 *
 * Toda recusa vira um `ErroDeTokenGoogle` novo, de mensagem fixa e sem
 * `cause`: o erro do `jose` carrega o `payload` (e-mail e `sub`) e nunca sai
 * daqui.
 */
export function criarVerificadorGoogleJose(
  opcoes: OpcoesDoVerificadorJose,
): VerificadorDeTokenGoogle {
  if (opcoes.clientIds.length === 0) {
    throw new TypeError('verificador Google: nenhum client ID');
  }
  const audiencia = [...opcoes.clientIds];
  const chaves = opcoes.chaves ?? chavesRemotasDoGoogle();
  const relogio = opcoes.relogio ?? relogioDoSistema;

  return {
    async verificar(idToken, opcoesDaVerificacao) {
      let payload: JWTPayload;
      try {
        ({ payload } = await jwtVerify(idToken, chaves, {
          algorithms: ['RS256'],
          issuer: [...EMISSORES_DO_GOOGLE],
          audience: audiencia,
          clockTolerance: TOLERANCIA_DO_RELOGIO_S,
          currentDate: relogio.agora(),
          maxTokenAge:
            opcoesDaVerificacao?.idadeMaximaS ?? IDADE_MAXIMA_PADRAO_S,
          requiredClaims: ['sub', 'iat', 'exp', 'email'],
        }));
      } catch (erro) {
        throw new ErroDeTokenGoogle(motivoDaRecusa(erro));
      }
      return identidadeDo(payload);
    },
  };
}

/**
 * Erro do `jose` de chave indisponível ou qualquer erro que não é do `jose`
 * (rede, DNS): `indisponivel`. Os demais erros do `jose`: `invalido`.
 */
function motivoDaRecusa(erro: unknown): 'invalido' | 'indisponivel' {
  if (erro instanceof errors.JOSEError) {
    return CODIGOS_DE_INDISPONIBILIDADE.has(erro.code)
      ? 'indisponivel'
      : 'invalido';
  }
  return 'indisponivel';
}

/** Lê os claims já verificados; formato inesperado é `invalido`. */
function identidadeDo(payload: JWTPayload): IdentidadeGoogle {
  const { sub, iat } = payload;
  const email: unknown = payload.email;
  if (
    typeof sub !== 'string' ||
    sub === '' ||
    sub.length > TAMANHO_MAXIMO_DO_SUB ||
    typeof email !== 'string' ||
    typeof iat !== 'number'
  ) {
    throw new ErroDeTokenGoogle('invalido');
  }
  return {
    sub,
    email,
    emailVerificado: payload.email_verified === true,
    emitidoEm: new Date(iat * 1000),
  };
}
