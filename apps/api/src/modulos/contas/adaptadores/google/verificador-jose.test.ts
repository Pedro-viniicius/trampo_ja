import {
  createLocalJWKSet,
  exportJWK,
  type FetchImplementation,
  generateKeyPair,
  importJWK,
  type JWK,
  type JWTPayload,
  SignJWT,
} from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { RelogioFixo } from '../../../../compartilhado/dominio/relogio.js';
import {
  ErroDeTokenGoogle,
  type IdentidadeGoogle,
} from '../../dominio/portas.js';
import {
  chavesRemotasDoGoogle,
  criarVerificadorGoogleJose,
  URL_DAS_CHAVES_DO_GOOGLE,
} from './verificador-jose.js';

/**
 * CA101, CA105: o verificador com `jose` é testado com chaves RSA geradas
 * aqui. Nenhum teste chama a rede: o JWKS é local (`createLocalJWKSet`) ou o
 * remoto com um `fetch` falso.
 */

const WEB = '123456789012-web000.apps.googleusercontent.com';
const IOS = '123456789012-ios000.apps.googleusercontent.com';
const SUB = '109876543210987654321';
const EMAIL = 'maria.silva@exemplo.com';
const AGORA = new Date('2026-11-19T12:00:00.000Z');
const AGORA_S = AGORA.getTime() / 1000;

type ChavePrivada = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

let chavePrivada: ChavePrivada;
let outraChavePrivada: ChavePrivada;
let jwkPublica: JWK;
let jwkPrivada: JWK;

beforeAll(async () => {
  const par = await generateKeyPair('RS256', { extractable: true });
  chavePrivada = par.privateKey;
  jwkPrivada = await exportJWK(par.privateKey);
  jwkPublica = {
    ...(await exportJWK(par.publicKey)),
    kid: 'chave-1',
    alg: 'RS256',
    use: 'sig',
  };
  outraChavePrivada = (await generateKeyPair('RS256')).privateKey;
});

function jwks() {
  return { keys: [jwkPublica] };
}

interface OpcoesDoToken {
  readonly claims?: JWTPayload;
  /** Claims que saem do token (ex.: `email`). */
  readonly sem?: readonly string[];
  readonly kid?: string;
  readonly chave?: ChavePrivada;
}

/** ID token no formato do Google, assinado com a chave do teste. */
async function token(opcoes: OpcoesDoToken = {}): Promise<string> {
  const claims: JWTPayload = {
    iss: 'https://accounts.google.com',
    aud: WEB,
    sub: SUB,
    email: EMAIL,
    email_verified: true,
    iat: AGORA_S - 60,
    exp: AGORA_S + 3540,
    ...opcoes.claims,
  };
  for (const claim of opcoes.sem ?? []) {
    delete claims[claim];
  }
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: opcoes.kid ?? 'chave-1' })
    .sign(opcoes.chave ?? chavePrivada);
}

function verificador(relogio = new RelogioFixo(AGORA)) {
  return criarVerificadorGoogleJose({
    clientIds: [WEB, IOS],
    chaves: createLocalJWKSet(jwks()),
    relogio,
  });
}

async function recusa(
  promessa: Promise<IdentidadeGoogle>,
): Promise<ErroDeTokenGoogle> {
  try {
    await promessa;
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroDeTokenGoogle);
    return erro as ErroDeTokenGoogle;
  }
  throw new Error('era esperada uma recusa');
}

describe('CA101 — verificador do ID token do Google (jose)', () => {
  it('aceita o token válido e devolve sub, e-mail, e-mail verificado e iat', async () => {
    expect(await verificador().verificar(await token())).toEqual({
      sub: SUB,
      email: EMAIL,
      emailVerificado: true,
      emitidoEm: new Date((AGORA_S - 60) * 1000),
    });
  });

  it('aceita as duas grafias do emissor e os dois client IDs', async () => {
    const v = verificador();
    for (const claims of [
      { iss: 'accounts.google.com' },
      { aud: IOS },
      { aud: [IOS, 'outro'] },
    ]) {
      expect((await v.verificar(await token({ claims }))).sub).toBe(SUB);
    }
  });

  it('email_verified só vale como verificado quando é o booleano true', async () => {
    const v = verificador();
    for (const email_verified of ['true', 1, false, null]) {
      const identidade = await v.verificar(
        await token({ claims: { email_verified } }),
      );
      expect(identidade.emailVerificado).toBe(false);
    }
    const semClaim = await v.verificar(
      await token({ sem: ['email_verified'] }),
    );
    expect(semClaim.emailVerificado).toBe(false);
  });

  it.each([
    ['emissor de outro provedor', { iss: 'https://evil.example.com' }],
    ['emissor com https na grafia curta', { iss: 'https://accounts.google' }],
    ['público de outro app', { aud: '999-outro.apps.googleusercontent.com' }],
    ['expirado além dos 30 s de tolerância', { exp: AGORA_S - 31 }],
    ['emitido no futuro além da tolerância', { iat: AGORA_S + 31 }],
    ['ainda não válido (nbf)', { nbf: AGORA_S + 31 }],
    ['emitido há mais de 1 h', { iat: AGORA_S - 3631, exp: AGORA_S + 60 }],
    ['sub vazio', { sub: '' }],
    ['sub acima de 255', { sub: '1'.repeat(256) }],
    ['e-mail que não é texto', { email: 42 }],
  ])('recusa como invalido: %s', async (_caso, claims) => {
    const erro = await recusa(verificador().verificar(await token({ claims })));
    expect(erro.motivo).toBe('invalido');
  });

  it('aceita o token expirado há até 30 s (tolerância)', async () => {
    const identidade = await verificador().verificar(
      await token({ claims: { exp: AGORA_S - 29 } }),
    );
    expect(identidade.sub).toBe(SUB);
  });

  it.each(['sub', 'email', 'iat', 'exp', 'iss', 'aud'])(
    'recusa como invalido o token sem %s',
    async (claim) => {
      const erro = await recusa(
        verificador().verificar(await token({ sem: [claim] })),
      );
      expect(erro.motivo).toBe('invalido');
    },
  );

  it('recusa a assinatura de outra chave com o mesmo kid', async () => {
    const erro = await recusa(
      verificador().verificar(await token({ chave: outraChavePrivada })),
    );
    expect(erro.motivo).toBe('invalido');
  });

  it('recusa o kid desconhecido', async () => {
    const erro = await recusa(
      verificador().verificar(await token({ kid: 'chave-que-nao-existe' })),
    );
    expect(erro.motivo).toBe('invalido');
  });

  it('só aceita RS256: recusa HS256, RS512 e alg none', async () => {
    const claims = {
      iss: 'https://accounts.google.com',
      aud: WEB,
      sub: SUB,
      email: EMAIL,
      iat: AGORA_S - 60,
      exp: AGORA_S + 3540,
    };
    const hs256 = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256', kid: 'chave-1' })
      .sign(new TextEncoder().encode('segredo-compartilhado-qualquer-32b'));
    // A mesma chave RSA do JWKS, assinando com outro algoritmo.
    const rs512 = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS512', kid: 'chave-1' })
      .sign(await importJWK({ ...jwkPrivada, alg: 'RS512' }, 'RS512'));
    const semAssinatura = [
      Buffer.from(JSON.stringify({ alg: 'none', kid: 'chave-1' })).toString(
        'base64url',
      ),
      Buffer.from(JSON.stringify(claims)).toString('base64url'),
      '',
    ].join('.');

    for (const recusado of [hs256, rs512, semAssinatura]) {
      const erro = await recusa(verificador().verificar(recusado));
      expect(erro.motivo).toBe('invalido');
    }
  });

  it('recusa texto que não é JWT', async () => {
    for (const lixo of ['', 'abc', 'a.b.c', `${'x'.repeat(10)}.`]) {
      const erro = await recusa(verificador().verificar(lixo));
      expect(erro.motivo).toBe('invalido');
    }
  });

  describe('reautenticação (idadeMaximaS, CA103)', () => {
    it('aceita o token emitido há até 10 min', async () => {
      const identidade = await verificador().verificar(
        await token({ claims: { iat: AGORA_S - 590 } }),
        { idadeMaximaS: 600 },
      );
      expect(identidade.sub).toBe(SUB);
    });

    it('recusa o token emitido há mais de 10 min (além da tolerância)', async () => {
      const erro = await recusa(
        verificador().verificar(
          await token({ claims: { iat: AGORA_S - 631 } }),
          { idadeMaximaS: 600 },
        ),
      );
      expect(erro.motivo).toBe('invalido');
    });
  });

  it('CA104 — a recusa não carrega o payload: mensagem fixa e sem cause', async () => {
    const erro = await recusa(
      verificador().verificar(await token({ claims: { aud: 'outro' } })),
    );

    expect(erro.message).toBe('token_google_invalido');
    expect(erro.cause).toBeUndefined();
    expect(Object.keys(erro).sort()).toEqual(['motivo', 'name']);
    const tudo = `${String(erro)} ${erro.stack} ${JSON.stringify(erro)}`;
    expect(tudo).not.toContain(SUB);
    expect(tudo).not.toContain(EMAIL);
  });

  it('usa o relógio injetado como hora atual', async () => {
    const relogio = new RelogioFixo(AGORA);
    const v = verificador(relogio);
    const valido = await token();
    expect((await v.verificar(valido)).sub).toBe(SUB);

    relogio.avancar(3600 * 1000);
    expect((await recusa(v.verificar(valido))).motivo).toBe('invalido');
  });

  it('exige ao menos um client ID', () => {
    expect(() =>
      criarVerificadorGoogleJose({
        clientIds: [],
        chaves: createLocalJWKSet(jwks()),
      }),
    ).toThrow(TypeError);
  });
});

describe('CA107 — JWKS remoto do Google com fetch falso (sem rede)', () => {
  function comFetch(buscar: FetchImplementation, relogio?: RelogioFixo) {
    return criarVerificadorGoogleJose({
      clientIds: [WEB],
      chaves: chavesRemotasDoGoogle(buscar),
      // O cache do JWKS usa o relógio real; o token, o relógio do teste.
      relogio: relogio ?? new RelogioFixo(AGORA),
    });
  }

  function respostaJson(corpo: unknown, status = 200) {
    return new Response(JSON.stringify(corpo), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  }

  it('busca as chaves só na URL fixa do Google e aceita o token', async () => {
    const urls: string[] = [];
    const v = comFetch(async (url) => {
      urls.push(String(url));
      return respostaJson(jwks());
    });

    expect((await v.verificar(await token())).sub).toBe(SUB);
    expect(urls).toEqual([URL_DAS_CHAVES_DO_GOOGLE]);
  });

  it('kid desconhecido logo depois de buscar não busca de novo (espera de 30 s) e é invalido', async () => {
    let buscas = 0;
    const v = comFetch(async () => {
      buscas += 1;
      return respostaJson(jwks());
    });
    await v.verificar(await token());

    const erro = await recusa(v.verificar(await token({ kid: 'nova' })));
    const outro = await recusa(v.verificar(await token({ kid: 'outra' })));

    expect(erro.motivo).toBe('invalido');
    expect(outro.motivo).toBe('invalido');
    expect(buscas).toBe(1);
  });

  it.each([
    [
      'falha de rede',
      async () => {
        throw new TypeError('fetch failed');
      },
    ],
    [
      'tempo esgotado',
      async () => {
        throw new DOMException('tempo esgotado', 'TimeoutError');
      },
    ],
    ['resposta 503', async () => respostaJson({ erro: 'fora' }, 503)],
    [
      'resposta que não é JSON',
      async () => new Response('<html>', { status: 200 }),
    ],
    ['JWKS malformado', async () => respostaJson({ chaves: [] })],
  ] satisfies [string, FetchImplementation][])(
    'chaves indisponíveis (%s) é indisponivel, sem cause',
    async (_caso, buscar) => {
      const erro = await recusa(comFetch(buscar).verificar(await token()));
      expect(erro.motivo).toBe('indisponivel');
      expect(erro.message).toBe('token_google_indisponivel');
      expect(erro.cause).toBeUndefined();
    },
  );
});
