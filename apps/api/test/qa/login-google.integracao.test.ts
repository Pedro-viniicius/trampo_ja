/**
 * QA do login com Google na API montada (plano `login-google`, CA99–CA108),
 * com o Postgres de teste e a composição de verdade. O verificador do ID
 * token é o fake em memória (CA105: nada de rede); o adaptador `jose` é
 * exercitado à parte, com chaves RSA geradas aqui, nas recusas estranhas.
 *
 * Cada teste usa `sub`, e-mail e ID token únicos.
 */
import { randomUUID } from 'node:crypto';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  SignJWT,
} from 'jose';
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { RelogioFixo } from '../../src/compartilhado/dominio/relogio.js';
import { LIMITES_PADRAO_POR_CONTA } from '../../src/compartilhado/http/limite-por-conta.js';
import { criarLogger } from '../../src/compartilhado/http/logger.js';
import type { Aplicacao } from '../../src/composicao.js';
import { VerificadorGoogleEmMemoria } from '../../src/modulos/contas/adaptadores/memoria/verificador-google-memoria.js';
import { ErroDeTokenGoogle } from '../../src/modulos/contas/dominio/portas.js';
import { criarVerificadorGoogleJose } from '../../src/modulos/contas/index.js';
import { bancoDeTeste } from '../banco-teste.js';
import {
  criarUsuarioSemPerfil,
  montar,
  pedir,
  TEMPO_COM_HASH,
} from './apoio.js';
import { gravarLapide, limparBancoL3, MINUTO } from './apoio-l3.js';

const GOOGLE = '/sessoes/google';
const AGORA = new Date('2026-11-19T12:00:00.000Z');

let relogio: RelogioFixo;
let verificador: VerificadorGoogleEmMemoria;
const abertas: Aplicacao[] = [];

async function montarComGoogle(
  extras: Parameters<typeof montar>[0] = {},
): Promise<Aplicacao> {
  const aplicacao = await montar({
    relogio,
    verificadorGoogle: verificador,
    ...extras,
  });
  abertas.push(aplicacao);
  return aplicacao;
}

interface ContaGoogle {
  readonly sub: string;
  readonly email: string;
  readonly idToken: string;
}

/** Identidade Google nova, com um ID token emitido agora (ou `emitidoEm`). */
function novoGoogle(
  campos: Partial<{
    email: string;
    sub: string;
    emailVerificado: boolean;
    emitidoEm: Date;
  }> = {},
): ContaGoogle {
  const sub = campos.sub ?? `1${Date.now()}${Math.floor(Math.random() * 1e9)}`;
  const email = campos.email ?? `g-${randomUUID()}@exemplo.test`;
  const idToken = `id-token-qa-${randomUUID()}`;
  verificador.registrar(idToken, {
    sub,
    email,
    emailVerificado: campos.emailVerificado ?? true,
    emitidoEm: campos.emitidoEm ?? relogio.agora(),
  });
  return { sub, email, idToken };
}

/** Outro ID token da mesma conta Google, emitido agora. */
function outroToken(conta: ContaGoogle, emitidoEm = relogio.agora()): string {
  const idToken = `id-token-qa-${randomUUID()}`;
  verificador.registrar(idToken, {
    sub: conta.sub,
    email: conta.email,
    emailVerificado: true,
    emitidoEm,
  });
  return idToken;
}

async function linhas(
  consulta: ReturnType<typeof sql>,
): Promise<Record<string, unknown>[]> {
  const { rows } = await consulta.execute(bancoDeTeste());
  return rows as Record<string, unknown>[];
}

async function contaDoSub(sub: string): Promise<Record<string, unknown>[]> {
  return linhas(sql`select c.id, c.email, c.senha_hash, i.provedor, i.sub
    from identidades_externas i join contas c on c.id = i.conta_id
    where i.sub = ${sub}`);
}

async function contasComEmail(email: string): Promise<number> {
  const r = await linhas(
    sql`select count(*)::int as n from contas where email = ${email.toLowerCase()}`,
  );
  return r[0]?.n as number;
}

async function totais(): Promise<Record<string, number>> {
  const r = await linhas(sql`select
      (select count(*)::int from contas) as contas,
      (select count(*)::int from identidades_externas) as identidades,
      (select count(*)::int from sessoes) as sessoes`);
  return r[0] as Record<string, number>;
}

/** Cria a conta Google pelo HTTP (409 → 201) e devolve o token de sessão. */
async function criarContaGoogle(
  app: Aplicacao,
  conta: ContaGoogle = novoGoogle(),
): Promise<ContaGoogle & { readonly token: string; readonly contaId: string }> {
  const r = await pedir(app, 'POST', GOOGLE, {
    corpo: { idToken: conta.idToken, aceiteDosTermos: true },
  });
  expect(r.status, r.texto).toBe(201);
  const [linha] = await contaDoSub(conta.sub);
  return {
    ...conta,
    token: (r.corpo as { token: string }).token,
    contaId: linha?.id as string,
  };
}

/** A sessão continua valendo: rota autenticada não dá 401. */
async function sessaoValida(app: Aplicacao, token: string): Promise<boolean> {
  const r = await pedir(app, 'GET', '/perfis/eu', { token });
  return r.status !== 401;
}

beforeAll(async () => {
  await limparBancoL3();
});

afterEach(async () => {
  for (const app of abertas.splice(0)) {
    await app.fechar();
  }
  await limparBancoL3();
});

afterAll(async () => {
  await limparBancoL3();
});

function preparar(): void {
  relogio = new RelogioFixo(AGORA);
  verificador = new VerificadorGoogleEmMemoria(relogio);
}

describe('CA99/CA100 — primeira entrada e entradas seguintes, no Postgres', () => {
  it('409 aceite_obrigatorio não grava nada; com o aceite, 201 cria conta sem senha, identidade e sessão; depois, 200 na mesma conta', async () => {
    preparar();
    const app = await montarComGoogle();
    const conta = novoGoogle();

    const primeira = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: conta.idToken },
    });
    expect(primeira.status).toBe(409);
    expect(primeira.corpo).toEqual({ erro: 'aceite_obrigatorio' });
    expect(await totais()).toEqual({ contas: 0, identidades: 0, sessoes: 0 });

    // `aceiteDosTermos: false` também não cria.
    const recusada = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: conta.idToken, aceiteDosTermos: false },
    });
    expect(recusada.status).toBe(409);
    expect(recusada.corpo).toEqual({ erro: 'aceite_obrigatorio' });
    expect(await totais()).toEqual({ contas: 0, identidades: 0, sessoes: 0 });

    const criada = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: conta.idToken, aceiteDosTermos: true },
    });
    expect(criada.status).toBe(201);
    expect(Object.keys(criada.corpo as object)).toEqual(['token']);
    const [linha] = await contaDoSub(conta.sub);
    expect(linha).toMatchObject({
      email: conta.email,
      senha_hash: null,
      provedor: 'google',
      sub: conta.sub,
    });
    expect(await totais()).toEqual({ contas: 1, identidades: 1, sessoes: 1 });
    const token1 = (criada.corpo as { token: string }).token;
    expect(await sessaoValida(app, token1)).toBe(true);

    // Entrada seguinte, com outro ID token da mesma conta e sem aceite.
    const seguinte = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: outroToken(conta) },
    });
    expect(seguinte.status).toBe(200);
    expect(Object.keys(seguinte.corpo as object)).toEqual(['token']);
    const token2 = (seguinte.corpo as { token: string }).token;
    expect(token2).not.toBe(token1);
    expect(await totais()).toEqual({ contas: 1, identidades: 1, sessoes: 2 });
    expect(await sessaoValida(app, token2)).toBe(true);
    expect(await sessaoValida(app, token1)).toBe(true);
  });

  it('a entrada com o aceite numa conta que já existe responde 200 (não cria outra)', async () => {
    preparar();
    const app = await montarComGoogle();
    const conta = await criarContaGoogle(app);

    const r = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: outroToken(conta), aceiteDosTermos: true },
    });

    expect(r.status).toBe(200);
    expect(await totais()).toMatchObject({ contas: 1, identidades: 1 });
  });

  it('D81 — o e-mail novo do Google não muda contas.email: a conta é achada pelo sub', async () => {
    preparar();
    const app = await montarComGoogle();
    const conta = await criarContaGoogle(app);
    const emailNovo = `trocado-${randomUUID()}@exemplo.test`;
    const tokenComEmailNovo = `id-token-qa-${randomUUID()}`;
    verificador.registrar(tokenComEmailNovo, {
      sub: conta.sub,
      email: emailNovo,
      emailVerificado: true,
      emitidoEm: relogio.agora(),
    });

    const r = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: tokenComEmailNovo },
    });

    expect(r.status).toBe(200);
    expect((await contaDoSub(conta.sub))[0]?.email).toBe(conta.email);
    expect(await contasComEmail(emailNovo)).toBe(0);
  });
});

describe('CA101 — corpo fechado e token recusado, sem gravar nada', () => {
  it.each([
    ['email vindo do app', { email: 'x@exemplo.test' }],
    ['sub vindo do app', { sub: '123' }],
    ['chave desconhecida', { outra: 1 }],
    ['aceite em texto', { aceiteDosTermos: 'true' }],
    ['aceite numérico', { aceiteDosTermos: 1 }],
  ])('%s: 400 sem chegar ao verificador', async (_nome, extra) => {
    preparar();
    const app = await montarComGoogle();
    const conta = novoGoogle();

    const r = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: conta.idToken, aceiteDosTermos: true, ...extra },
    });

    expect(r.status).toBe(400);
    expect(verificador.pedidos).toHaveLength(0);
    expect(await totais()).toEqual({ contas: 0, identidades: 0, sessoes: 0 });
  });

  it.each([
    ['sem corpo', undefined],
    ['corpo vazio', {}],
    ['idToken vazio', { idToken: '' }],
    ['idToken numérico', { idToken: 123 }],
    ['idToken nulo', { idToken: null }],
    ['idToken de 4097 caracteres', { idToken: 'a'.repeat(4097) }],
    ['idToken em lista', { idToken: ['a'] }],
  ])('%s: 400 sem chegar ao verificador', async (_nome, corpo) => {
    preparar();
    const app = await montarComGoogle();

    const r = await pedir(app, 'POST', GOOGLE, { corpo });

    expect(r.status).toBe(400);
    expect(verificador.pedidos).toHaveLength(0);
  });

  it('token que o verificador não reconhece: 401 token_google_invalido, sem o motivo e sem gravar', async () => {
    preparar();
    const app = await montarComGoogle();

    const r = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: 'token-forjado', aceiteDosTermos: true },
    });

    expect(r.status).toBe(401);
    expect(r.corpo).toEqual({ erro: 'token_google_invalido' });
    expect(await totais()).toEqual({ contas: 0, identidades: 0, sessoes: 0 });
  });

  it('e-mail não verificado: 403 email_nao_verificado, mesmo com o aceite, e nada é criado', async () => {
    preparar();
    const app = await montarComGoogle();
    const conta = novoGoogle({ emailVerificado: false });

    const r = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: conta.idToken, aceiteDosTermos: true },
    });

    expect(r.status).toBe(403);
    expect(r.corpo).toEqual({ erro: 'email_nao_verificado' });
    expect(await totais()).toEqual({ contas: 0, identidades: 0, sessoes: 0 });
  });
});

describe('CA102 — sem vínculo automático', () => {
  it('e-mail de conta com senha (mesmo com outra caixa): 409 email_em_uso, sem identidade e sem mudar a conta', async () => {
    preparar();
    const app = await montarComGoogle();
    const usuario = await criarUsuarioSemPerfil();
    const antes = await linhas(
      sql`select * from contas where id = ${usuario.contaId}::uuid`,
    );

    for (const email of [usuario.email, usuario.email.toUpperCase()]) {
      const conta = novoGoogle({ email });
      const r = await pedir(app, 'POST', GOOGLE, {
        corpo: { idToken: conta.idToken, aceiteDosTermos: true },
      });
      expect(r.status, email).toBe(409);
      expect(r.corpo).toEqual({ erro: 'email_em_uso' });
    }

    const depois = await linhas(
      sql`select * from contas where id = ${usuario.contaId}::uuid`,
    );
    expect(depois).toEqual(antes);
    const identidades = await linhas(
      sql`select count(*)::int as n from identidades_externas`,
    );
    expect(identidades[0]?.n).toBe(0);
  });

  it('e-mail de outra conta Google (outro sub): 409 email_em_uso e a identidade dela não muda', async () => {
    preparar();
    const app = await montarComGoogle();
    const primeira = await criarContaGoogle(app);
    const intrusa = novoGoogle({ email: primeira.email });

    const r = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: intrusa.idToken, aceiteDosTermos: true },
    });

    expect(r.status).toBe(409);
    expect(r.corpo).toEqual({ erro: 'email_em_uso' });
    expect(await contaDoSub(intrusa.sub)).toEqual([]);
    expect(await contaDoSub(primeira.sub)).toHaveLength(1);
  });

  it(
    'POST /sessoes numa conta só-Google: 401 credenciais_invalidas (com qualquer senha)',
    async () => {
      preparar();
      const app = await montarComGoogle();
      const conta = await criarContaGoogle(app);

      for (const senha of ['', 'qualquer-senha-123', 'x'.repeat(128)]) {
        const r = await pedir(app, 'POST', '/sessoes', {
          corpo: { email: conta.email, senha },
        });
        // Senha vazia pode ser 400 (formato); nunca abre sessão.
        expect([400, 401]).toContain(r.status);
        expect(r.texto).not.toContain('token"');
      }
      const r = await pedir(app, 'POST', '/sessoes', {
        corpo: { email: conta.email, senha: 'senha-que-nao-existe-1' },
      });
      expect(r.status).toBe(401);
      expect(r.corpo).toEqual({ erro: 'credenciais_invalidas' });
    },
    TEMPO_COM_HASH,
  );
});

describe('CA103/CA104 — exclusão e exportação confirmadas com Google, no Postgres', () => {
  it('exclusão com token novo do mesmo Google: 204, conta, identidade e sessões somem e a lápide fica', async () => {
    preparar();
    const app = await montarComGoogle();
    const conta = await criarContaGoogle(app);
    const outra = await criarContaGoogle(app);

    const r = await pedir(app, 'POST', '/contas/eu/exclusao', {
      token: conta.token,
      corpo: { idTokenGoogle: outroToken(conta) },
    });

    expect(r.status, r.texto).toBe(204);
    expect(r.cabecalhos['cache-control']).toBe('no-store');
    expect(await contaDoSub(conta.sub)).toEqual([]);
    const restos = await linhas(sql`select
        (select count(*)::int from contas where id = ${conta.contaId}::uuid) as contas,
        (select count(*)::int from sessoes where conta_id = ${conta.contaId}::uuid) as sessoes,
        (select count(*)::int from identidades_externas where conta_id = ${conta.contaId}::uuid) as identidades,
        (select count(*)::int from contas_excluidas where id = ${conta.contaId}::uuid) as lapides`);
    expect(restos[0]).toEqual({
      contas: 0,
      sessoes: 0,
      identidades: 0,
      lapides: 1,
    });
    expect(await sessaoValida(app, conta.token)).toBe(false);
    // A outra conta Google não foi tocada.
    expect(await contaDoSub(outra.sub)).toHaveLength(1);
    expect(await sessaoValida(app, outra.token)).toBe(true);

    // O mesmo Google volta como conta nova (pede o aceite de novo).
    const deNovo = await pedir(app, 'POST', GOOGLE, {
      corpo: { idToken: outroToken(conta) },
    });
    expect(deNovo.status).toBe(409);
    expect(deNovo.corpo).toEqual({ erro: 'aceite_obrigatorio' });
  });

  it('token de 10 min passa; de 10 min e 31 s não (403 google_nao_confere, nunca 401) e a sessão continua', async () => {
    preparar();
    const app = await montarComGoogle();
    const conta = await criarContaGoogle(app);
    const noLimite = outroToken(conta);
    const velho = outroToken(conta);
    relogio.avancar(10 * MINUTO + 31_000);

    const recusada = await pedir(app, 'POST', '/contas/eu/exportacao', {
      token: conta.token,
      corpo: { idTokenGoogle: velho },
    });
    expect(recusada.status).toBe(403);
    expect(recusada.corpo).toEqual({ erro: 'google_nao_confere' });
    expect(recusada.cabecalhos['cache-control']).toBe('no-store');
    expect(await sessaoValida(app, conta.token)).toBe(true);

    const novo = outroToken(
      conta,
      new Date(relogio.agora().getTime() - 600_000),
    );
    const aceita = await pedir(app, 'POST', '/contas/eu/exportacao', {
      token: conta.token,
      corpo: { idTokenGoogle: novo },
    });
    expect(aceita.status, aceita.texto).toBe(200);
    expect(noLimite).not.toBe(novo);
  });

  it.each([
    ['outro Google (outro sub)', 'outro'],
    ['token forjado', 'forjado'],
    ['token vazio', 'vazio'],
  ])('%s: 403 google_nao_confere e nada é excluído', async (_nome, caso) => {
    preparar();
    const app = await montarComGoogle();
    const conta = await criarContaGoogle(app);
    const idTokenGoogle =
      caso === 'outro'
        ? novoGoogle().idToken
        : caso === 'forjado'
          ? 'forjado'
          : '';

    const r = await pedir(app, 'POST', '/contas/eu/exclusao', {
      token: conta.token,
      corpo: { idTokenGoogle },
    });

    expect(r.status).toBe(403);
    expect(r.corpo).toEqual({ erro: 'google_nao_confere' });
    expect(await contaDoSub(conta.sub)).toHaveLength(1);
    expect(await sessaoValida(app, conta.token)).toBe(true);
  });

  it('o token de outra conta Google que também tem conta aqui não exclui a minha', async () => {
    preparar();
    const app = await montarComGoogle();
    const minha = await criarContaGoogle(app);
    const dela = await criarContaGoogle(app);

    const r = await pedir(app, 'POST', '/contas/eu/exclusao', {
      token: minha.token,
      corpo: { idTokenGoogle: outroToken(dela) },
    });

    expect(r.status).toBe(403);
    expect(r.corpo).toEqual({ erro: 'google_nao_confere' });
    expect(await contaDoSub(minha.sub)).toHaveLength(1);
    expect(await contaDoSub(dela.sub)).toHaveLength(1);
  });

  it('conta com senha mandando idTokenGoogle (de um Google com o mesmo e-mail): 403 google_nao_confere', async () => {
    preparar();
    const app = await montarComGoogle();
    const usuario = await criarUsuarioSemPerfil();
    const google = novoGoogle({ email: usuario.email });

    const r = await pedir(app, 'POST', '/contas/eu/exclusao', {
      token: usuario.token,
      corpo: { idTokenGoogle: google.idToken },
    });

    expect(r.status).toBe(403);
    expect(r.corpo).toEqual({ erro: 'google_nao_confere' });
    const restam = await linhas(
      sql`select count(*)::int as n from contas where id = ${usuario.contaId}::uuid`,
    );
    expect(restam[0]?.n).toBe(1);
  });

  it.each([
    ['senha e token juntos', { senha: 'x', idTokenGoogle: 'y' }],
    ['token nulo', { idTokenGoogle: null }],
    ['token numérico', { idTokenGoogle: 1 }],
    ['token de 4097', { idTokenGoogle: 'a'.repeat(4097) }],
    ['chave sub', { sub: '1' }],
  ])('%s: 400 e nada é excluído', async (_nome, corpo) => {
    preparar();
    const app = await montarComGoogle();
    const conta = await criarContaGoogle(app);
    const antes = verificador.pedidos.length;

    const r = await pedir(app, 'POST', '/contas/eu/exclusao', {
      token: conta.token,
      corpo,
    });

    expect(r.status).toBe(400);
    expect(verificador.pedidos.length).toBe(antes);
    expect(await contaDoSub(conta.sub)).toHaveLength(1);
  });

  it('exportação da conta Google traz identidadesExternas com provedor, sub e vinculadaEm', async () => {
    preparar();
    const app = await montarComGoogle();
    const conta = await criarContaGoogle(app);

    const r = await pedir(app, 'POST', '/contas/eu/exportacao', {
      token: conta.token,
      corpo: { idTokenGoogle: outroToken(conta) },
    });

    expect(r.status, r.texto).toBe(200);
    const corpo = r.corpo as {
      conta: { email: string };
      identidadesExternas: unknown[];
    };
    expect(corpo.conta.email).toBe(conta.email);
    expect(corpo.identidadesExternas).toEqual([
      { provedor: 'google', sub: conta.sub, vinculadaEm: AGORA.toISOString() },
    ]);
  });

  it(
    'exportação de conta só com senha traz identidadesExternas vazia',
    async () => {
      preparar();
      const app = await montarComGoogle();
      const email = `senha-${randomUUID()}@exemplo.test`;
      const senha = 'senha-forte-do-qa-1';
      const cadastro = await pedir(app, 'POST', '/contas', {
        corpo: { email, senha },
      });
      expect(cadastro.status, cadastro.texto).toBe(201);

      const r = await pedir(app, 'POST', '/contas/eu/exportacao', {
        token: (cadastro.corpo as { token: string }).token,
        corpo: { senha },
      });

      expect(r.status, r.texto).toBe(200);
      expect(
        (r.corpo as { identidadesExternas: unknown[] }).identidadesExternas,
      ).toEqual([]);
    },
    TEMPO_COM_HASH,
  );

  it('CA104 — a lápide refaz a exclusão: identidade que ficou some na limpeza', async () => {
    preparar();
    const app = await montarComGoogle();
    const conta = await criarContaGoogle(app);
    // Simula a exclusão que não terminou (escrita em voo): a lápide existe,
    // e a conta com a identidade ainda está lá.
    await gravarLapide(
      conta.contaId,
      new Date(relogio.agora().getTime() - 15 * MINUTO),
    );

    await app.limparRegistrosVencidos();

    expect(await contaDoSub(conta.sub)).toEqual([]);
    const restos = await linhas(
      sql`select count(*)::int as n from identidades_externas where conta_id = ${conta.contaId}::uuid`,
    );
    expect(restos[0]?.n).toBe(0);
  });
});

describe('CA107 — limites', () => {
  it('a reautenticação com Google conta no grupo de exclusão e exportação: 5 a cada 15 min, depois 429', async () => {
    preparar();
    const app = await montarComGoogle({
      rateLimit: undefined,
      limitesPorConta: LIMITES_PADRAO_POR_CONTA,
    });
    const conta = await criarContaGoogle(app);

    const status: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const rota = i % 2 === 0 ? 'exclusao' : 'exportacao';
      const r = await pedir(app, 'POST', `/contas/eu/${rota}`, {
        token: conta.token,
        corpo: { idTokenGoogle: 'forjado' },
      });
      status.push(r.status);
    }
    expect(status).toEqual([403, 403, 403, 403, 403]);

    // Nem o token certo passa depois do teto.
    const sexta = await pedir(app, 'POST', '/contas/eu/exclusao', {
      token: conta.token,
      corpo: { idTokenGoogle: outroToken(conta) },
    });
    expect(sexta.status).toBe(429);
    expect(await contaDoSub(conta.sub)).toHaveLength(1);
  });

  it('POST /sessoes/google: 10 por minuto por IP, contador próprio (POST /sessoes e POST /contas do mesmo IP seguem)', async () => {
    preparar();
    const app = await montarComGoogle({ rateLimit: undefined });
    const ip = '203.0.113.77';

    const status: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const r = await pedir(app, 'POST', GOOGLE, {
        ip,
        corpo: { idToken: 'forjado' },
      });
      status.push(r.status);
    }
    expect(status.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(status[10]).toBe(429);

    const daSenha = await pedir(app, 'POST', '/sessoes', {
      ip,
      corpo: { email: 'nao', senha: '' },
    });
    expect(daSenha.status).not.toBe(429);
    const doCadastro = await pedir(app, 'POST', '/contas', {
      ip,
      corpo: {},
    });
    expect(doCadastro.status).not.toBe(429);
    const outroIp = await pedir(app, 'POST', GOOGLE, {
      ip: '203.0.113.78',
      corpo: { idToken: 'forjado' },
    });
    expect(outroIp.status).toBe(401);
  });
});

describe('CA108 — primeiras entradas simultâneas pelo HTTP', () => {
  it('em 15 rodadas de 3 pedidos simultâneos com o mesmo sub: um 201, os outros 200, uma conta só e todas as sessões dela', async () => {
    preparar();
    const app = await montarComGoogle();

    for (let rodada = 0; rodada < 15; rodada += 1) {
      const conta = novoGoogle();
      const tokens = [conta.idToken, outroToken(conta), outroToken(conta)];
      const respostas = await Promise.all(
        tokens.map((idToken) =>
          pedir(app, 'POST', GOOGLE, {
            corpo: { idToken, aceiteDosTermos: true },
          }),
        ),
      );
      const status = respostas.map((r) => r.status).sort();
      expect(status, `rodada ${rodada}`).toEqual([200, 200, 201]);
      const donos = await contaDoSub(conta.sub);
      expect(donos).toHaveLength(1);
      expect(await contasComEmail(conta.email)).toBe(1);
      const sessoes = await linhas(
        sql`select count(*)::int as n from sessoes where conta_id = ${donos[0]?.id as string}::uuid`,
      );
      expect(sessoes[0]?.n).toBe(3);
    }
  });
});

describe('CA104 — log e respostas sem o ID token, o sub nem o e-mail', () => {
  it('em todos os caminhos (409, 201, 200, 401, 403, 409 e-mail, 503, exclusão e exportação com Google)', async () => {
    preparar();
    const escritas: string[] = [];
    const app = await montarComGoogle({
      logger: criarLogger({
        nivel: 'trace',
        destino: { write: (linha: string) => escritas.push(linha) },
      }),
    });
    const sentinelas: string[] = [];
    const vigiado = (
      campos: Parameters<typeof novoGoogle>[0] = {},
    ): ContaGoogle => {
      const c = novoGoogle({
        sub: `SubSentinela${Math.floor(Math.random() * 1e9)}`,
        email: `email.sentinela.${randomUUID()}@exemplo.test`,
        ...campos,
      });
      sentinelas.push(c.sub, c.email, c.idToken);
      return c;
    };

    const conta = vigiado();
    const respostas = [
      await pedir(app, 'POST', GOOGLE, { corpo: { idToken: conta.idToken } }),
      await pedir(app, 'POST', GOOGLE, {
        corpo: { idToken: conta.idToken, aceiteDosTermos: true },
      }),
      await pedir(app, 'POST', GOOGLE, { corpo: { idToken: conta.idToken } }),
      await pedir(app, 'POST', GOOGLE, {
        corpo: { idToken: 'TokenForjadoSentinela' },
      }),
      await pedir(app, 'POST', GOOGLE, {
        corpo: { idToken: vigiado({ emailVerificado: false }).idToken },
      }),
      await pedir(app, 'POST', GOOGLE, {
        corpo: {
          idToken: vigiado({ email: conta.email }).idToken,
          aceiteDosTermos: true,
        },
      }),
      await pedir(app, 'POST', GOOGLE, {
        corpo: { idToken: conta.idToken, email: conta.email, sub: conta.sub },
      }),
    ];
    sentinelas.push('TokenForjadoSentinela');
    const token =
      (respostas[1]?.corpo as { token: string } | undefined)?.token ?? '';

    verificador.falharCom('indisponivel');
    respostas.push(
      await pedir(app, 'POST', GOOGLE, { corpo: { idToken: conta.idToken } }),
    );
    verificador.normalizar();

    const reauth = outroToken(conta);
    sentinelas.push(reauth);
    respostas.push(
      await pedir(app, 'POST', '/contas/eu/exclusao', {
        token,
        corpo: { idTokenGoogle: vigiado().idToken },
      }),
    );
    // A exportação é o único lugar em que o sub e o e-mail aparecem na
    // resposta (é o dado da própria pessoa); só o log é conferido nela.
    const exportacao = await pedir(app, 'POST', '/contas/eu/exportacao', {
      token,
      corpo: { idTokenGoogle: reauth },
    });
    expect(exportacao.status).toBe(200);
    respostas.push(
      await pedir(app, 'POST', '/contas/eu/exclusao', {
        token,
        corpo: { idTokenGoogle: outroToken(conta) },
      }),
    );

    expect(respostas.map((r) => r.status)).toEqual([
      409, 201, 200, 401, 403, 409, 400, 503, 403, 204,
    ]);
    const log = escritas.join('');
    expect(log.length).toBeGreaterThan(0);
    for (const s of sentinelas) {
      expect(log, 'log').not.toContain(s);
      for (const r of respostas) {
        expect(r.texto, `resposta ${r.status}`).not.toContain(s);
      }
    }
    expect(log).not.toContain(token);
  });
});

describe('CA101 — adaptador jose: entradas estranhas são recusa (401), nunca indisponibilidade (503)', () => {
  const CLIENTE = '123456789012-web000.apps.googleusercontent.com';

  it.each([
    ['três pontos', '...'],
    ['cabeçalho que não é JSON', 'bm9wZQ.eyJ9.c2ln'],
    ['cabeçalho sem alg', `${btoa('{"kid":"k"}')}.e30.c2ln`],
    [
      'payload que não é JSON',
      `${btoa('{"alg":"RS256","kid":"k"}')}.bm9wZQ.c2ln`,
    ],
    ['JWE de cinco partes', 'a.b.c.d.e'],
    ['base64 com caracteres inválidos', '***.***.***'],
    ['alg desconhecido', `${btoa('{"alg":"XYZ","kid":"k"}')}.e30.c2ln`],
    [
      'crit não suportado',
      `${btoa('{"alg":"RS256","kid":"k","crit":["x"],"x":1}')}.e30.c2ln`,
    ],
    [
      'b64 falso',
      `${btoa('{"alg":"RS256","kid":"k","b64":false,"crit":["b64"]}')}.e30.c2ln`,
    ],
  ])('%s: invalido', async (_nome, idToken) => {
    const par = await generateKeyPair('RS256', { extractable: true });
    const jwk = { ...(await exportJWK(par.publicKey)), kid: 'k', alg: 'RS256' };
    const v = criarVerificadorGoogleJose({
      clientIds: [CLIENTE],
      chaves: createLocalJWKSet({ keys: [jwk] }),
      relogio: new RelogioFixo(AGORA),
    });

    const erro = await v.verificar(idToken).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroDeTokenGoogle);
    expect((erro as ErroDeTokenGoogle).motivo).toBe('invalido');
  });

  it.each([
    ['sub numérico', { sub: 12345 }],
    ['email numérico', { email: 5 }],
    [
      'iat no futuro (além da tolerância)',
      { iat: AGORA.getTime() / 1000 + 120 },
    ],
    ['aud de outro app', { aud: '999-outro.apps.googleusercontent.com' }],
    ['nbf no futuro', { nbf: AGORA.getTime() / 1000 + 600 }],
  ])('token assinado com %s: invalido', async (_nome, claims) => {
    const par = await generateKeyPair('RS256', { extractable: true });
    const jwk = { ...(await exportJWK(par.publicKey)), kid: 'k', alg: 'RS256' };
    const v = criarVerificadorGoogleJose({
      clientIds: [CLIENTE],
      chaves: createLocalJWKSet({ keys: [jwk] }),
      relogio: new RelogioFixo(AGORA),
    });
    const agoraS = AGORA.getTime() / 1000;
    const payload: JWTPayload = {
      iss: 'https://accounts.google.com',
      aud: CLIENTE,
      sub: '1234567890',
      email: 'a@exemplo.test',
      email_verified: true,
      iat: agoraS - 60,
      exp: agoraS + 3000,
      ...(claims as JWTPayload),
    };
    const idToken = await new SignJWT(payload)
      .setProtectedHeader({ alg: 'RS256', kid: 'k' })
      .sign(par.privateKey);

    const erro = await v.verificar(idToken).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroDeTokenGoogle);
    expect((erro as ErroDeTokenGoogle).motivo).toBe('invalido');
  });
});
