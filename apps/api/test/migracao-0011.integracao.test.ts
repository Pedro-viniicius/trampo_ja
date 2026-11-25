/**
 * Migração `0011_limites_e_indices` (plano `vistoria-seguranca`, CA9 e CA10):
 * índices das listas por dono e checks de tamanho dos textos livres de
 * `trampos`, `candidaturas` e `servicos`, com os mesmos limites do domínio.
 *
 * Toda escrita roda numa transação desfeita no fim (DDL é transacional no
 * Postgres): o banco de teste compartilhado não ganha linha nem perde a 0011.
 */
import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { describe, expect, it } from 'vitest';
import { down, up } from '../migracoes/0011_limites_e_indices.js';
import { LIMITES_DO_SERVICO } from '../src/modulos/servicos/dominio/servico.js';
import { MENSAGEM_TAMANHO } from '../src/modulos/trampos/dominio/candidatura.js';
import {
  CIDADE_TAMANHO,
  DESCRICAO_TAMANHO,
  TITULO_TAMANHO,
} from '../src/modulos/trampos/dominio/trampo.js';
import { bancoDeTeste } from './banco-teste.js';

const CONTA = '6a1f3c2e-9d4b-4e8a-b7c5-0f2e1d3c4b5a';
const FREELA = '2b8e4d6f-1a3c-4b5d-9e7f-8a0c2e4f6b1d';
// Um ponto de código de 4 bytes (2 unidades UTF-16): o check conta 1.
const EMOJI = '\u{1F600}';

const db = () => bancoDeTeste<unknown>();

/** Sentinela para desfazer a transação. */
class Desfazer extends Error {}

/**
 * Roda `corpo` numa transação sempre desfeita e devolve o erro do Postgres
 * (código e restrição), ou `undefined` se tudo passou. Outro erro sobe.
 */
async function emTransacaoDesfeita(
  corpo: (trx: Kysely<unknown>) => Promise<unknown>,
): Promise<{ code?: string; constraint?: string } | undefined> {
  let resultado: { code?: string; constraint?: string } | undefined;
  await db()
    .transaction()
    .execute(async (trx) => {
      try {
        await corpo(trx);
      } catch (erro) {
        const { code, constraint } = erro as {
          code?: unknown;
          constraint?: string;
        };
        // Só o erro do Postgres vira resultado; o de uma asserção sobe.
        if (typeof code !== 'string') {
          throw erro;
        }
        resultado = { code, constraint };
      }
      throw new Desfazer();
    })
    .catch((erro: unknown) => {
      if (!(erro instanceof Desfazer)) {
        throw erro;
      }
    });
  return resultado;
}

interface TextosDoTrampo {
  titulo?: string;
  descricao?: string;
  cidade?: string;
}

function inserirTrampo(
  conexao: Kysely<unknown>,
  id: string,
  textos: TextosDoTrampo = {},
) {
  return sql`insert into trampos (id, autor_id, titulo, descricao, categoria,
      cidade, cidade_normalizada, texto_busca, valor_centavos, status,
      versao, criado_em)
    values (${id}, ${CONTA}, ${textos.titulo ?? 'Pintura da sala'},
      ${textos.descricao ?? 'Pintar duas paredes'}, 'reformas',
      ${textos.cidade ?? 'Lavras'}, 'lavras', 'busca', 15000, 'aberto', 1,
      now())`.execute(conexao);
}

function inserirCandidatura(
  conexao: Kysely<unknown>,
  trampoId: string,
  mensagem: string,
) {
  return sql`insert into candidaturas (id, trampo_id, freelancer_id, mensagem,
      valor_proposto_centavos, status, criada_em)
    values (${randomUUID()}, ${trampoId}, ${FREELA}, ${mensagem}, 14000,
      'pendente', now())`.execute(conexao);
}

interface TextosDoServico {
  titulo?: string;
  descricao?: string;
  cidade?: string | null;
}

function inserirServico(conexao: Kysely<unknown>, textos: TextosDoServico) {
  const cidade = textos.cidade === undefined ? 'Lavras' : textos.cidade;
  return sql`insert into servicos (id, autor_id, titulo, descricao, categoria,
      cidade, cidade_normalizada, texto_busca, preco_base_centavos, status,
      criado_em)
    values (${randomUUID()}, ${CONTA}, ${textos.titulo ?? 'Eletricista'},
      ${textos.descricao ?? 'Tomadas e chuveiros'}, 'reformas', ${cidade},
      ${cidade === null ? null : 'lavras'}, 'busca', 9000, 'ativo',
      now())`.execute(conexao);
}

async function indices(conexao: Kysely<unknown>): Promise<string[]> {
  const { rows } = await sql<{ definicao: string }>`
    select indexdef as definicao from pg_indexes
    where indexname in ('trampos_autor_idx', 'candidaturas_freelancer_idx')
    order by indexname`.execute(conexao);
  return rows.map((r) => r.definicao);
}

async function checksDeTamanho(conexao: Kysely<unknown>): Promise<string[]> {
  const { rows } = await sql<{ nome: string }>`
    select conname as nome from pg_constraint
    where conname like '%\\_tamanho' escape '\\'
      and conrelid in ('trampos'::regclass, 'candidaturas'::regclass,
        'servicos'::regclass)
    order by conname`.execute(conexao);
  return rows.map((r) => r.nome);
}

const CHECKS = [
  'candidaturas_mensagem_tamanho',
  'servicos_cidade_tamanho',
  'servicos_descricao_tamanho',
  'servicos_titulo_tamanho',
  'trampos_cidade_tamanho',
  'trampos_descricao_tamanho',
  'trampos_titulo_tamanho',
];

describe('migração 0011_limites_e_indices — up', () => {
  it('o migrador carrega a 0011 da pasta de migrações e a aplica', async () => {
    const { rows } = await sql<{ nome: string }>`
      select name as nome from kysely_migration
      where name = '0011_limites_e_indices'`.execute(db());
    expect(rows).toEqual([{ nome: '0011_limites_e_indices' }]);
  });

  it('CA9 — cria os índices das listas por dono, na ordem das consultas', async () => {
    expect(await indices(db())).toEqual([
      'CREATE INDEX candidaturas_freelancer_idx ON public.candidaturas USING btree (freelancer_id, criada_em DESC, id DESC)',
      'CREATE INDEX trampos_autor_idx ON public.trampos USING btree (autor_id, criado_em DESC, id DESC)',
    ]);
  });

  it('CA10 — cria os sete checks de tamanho', async () => {
    expect(await checksDeTamanho(db())).toEqual(CHECKS);
  });
});

describe('CA10 — checks com os mesmos limites do domínio (pontos de código)', () => {
  it.each([
    ['título', 'titulo', TITULO_TAMANHO, 'trampos_titulo_tamanho'],
    ['descrição', 'descricao', DESCRICAO_TAMANHO, 'trampos_descricao_tamanho'],
    ['cidade', 'cidade', CIDADE_TAMANHO, 'trampos_cidade_tamanho'],
  ] as const)(
    'trampo: %s aceita do mínimo ao máximo em emojis e recusa fora disso',
    async (_rotulo, campo, limites, restricao) => {
      for (const tamanho of [limites.min, limites.max]) {
        expect(
          await emTransacaoDesfeita((trx) =>
            inserirTrampo(trx, randomUUID(), {
              [campo]: EMOJI.repeat(tamanho),
            }),
          ),
        ).toBeUndefined();
      }
      for (const tamanho of [limites.min - 1, limites.max + 1]) {
        expect(
          await emTransacaoDesfeita((trx) =>
            inserirTrampo(trx, randomUUID(), { [campo]: 'a'.repeat(tamanho) }),
          ),
        ).toEqual({ code: '23514', constraint: restricao });
      }
    },
  );

  it('candidatura: mensagem de 1 a 2000 pontos de código', async () => {
    for (const mensagem of [
      'a'.repeat(MENSAGEM_TAMANHO.min),
      EMOJI.repeat(MENSAGEM_TAMANHO.max),
    ]) {
      expect(
        await emTransacaoDesfeita(async (trx) => {
          const trampo = randomUUID();
          await inserirTrampo(trx, trampo);
          await inserirCandidatura(trx, trampo, mensagem);
        }),
      ).toBeUndefined();
    }
    for (const mensagem of ['', 'a'.repeat(MENSAGEM_TAMANHO.max + 1)]) {
      expect(
        await emTransacaoDesfeita(async (trx) => {
          const trampo = randomUUID();
          await inserirTrampo(trx, trampo);
          await inserirCandidatura(trx, trampo, mensagem);
        }),
      ).toEqual({ code: '23514', constraint: 'candidaturas_mensagem_tamanho' });
    }
  });

  it.each([
    ['título', 'titulo', LIMITES_DO_SERVICO.titulo, 'servicos_titulo_tamanho'],
    [
      'descrição',
      'descricao',
      LIMITES_DO_SERVICO.descricao,
      'servicos_descricao_tamanho',
    ],
    ['cidade', 'cidade', LIMITES_DO_SERVICO.cidade, 'servicos_cidade_tamanho'],
  ] as const)(
    'serviço: %s aceita do mínimo ao máximo em emojis e recusa fora disso',
    async (_rotulo, campo, limites, restricao) => {
      for (const tamanho of [limites.min, limites.max]) {
        expect(
          await emTransacaoDesfeita((trx) =>
            inserirServico(trx, { [campo]: EMOJI.repeat(tamanho) }),
          ),
        ).toBeUndefined();
      }
      for (const tamanho of [limites.min - 1, limites.max + 1]) {
        expect(
          await emTransacaoDesfeita((trx) =>
            inserirServico(trx, { [campo]: 'a'.repeat(tamanho) }),
          ),
        ).toEqual({ code: '23514', constraint: restricao });
      }
    },
  );

  it('serviço sem cidade (D7) continua aceito', async () => {
    expect(
      await emTransacaoDesfeita((trx) => inserirServico(trx, { cidade: null })),
    ).toBeUndefined();
  });

  it('texto em NFC no máximo cabe, como o domínio grava', async () => {
    // 80 "é" compostos: 80 pontos de código (160 em NFD).
    const titulo = 'é'.repeat(TITULO_TAMANHO.max).normalize('NFC');
    expect([...titulo]).toHaveLength(TITULO_TAMANHO.max);
    expect(
      await emTransacaoDesfeita((trx) =>
        inserirTrampo(trx, randomUUID(), { titulo }),
      ),
    ).toBeUndefined();
  });
});

describe('migração 0011_limites_e_indices — down', () => {
  it('remove os índices e os checks mesmo com linhas, sem apagar nada, e o up os recria', async () => {
    const trampo = randomUUID();
    expect(
      await emTransacaoDesfeita(async (trx) => {
        await inserirTrampo(trx, trampo);
        await inserirCandidatura(trx, trampo, 'Posso começar amanhã');
        await inserirServico(trx, {});

        await down(trx);
        expect(await indices(trx)).toEqual([]);
        expect(await checksDeTamanho(trx)).toEqual([]);
        const { rows } = await sql<{ n: number }>`
          select ((select count(*) from trampos where id = ${trampo})
            + (select count(*) from candidaturas where trampo_id = ${trampo}))::int
            as n`.execute(trx);
        expect(rows[0]?.n).toBe(2);

        await up(trx);
        expect(await indices(trx)).toHaveLength(2);
        expect(await checksDeTamanho(trx)).toEqual(CHECKS);
      }),
    ).toBeUndefined();
  });
});
