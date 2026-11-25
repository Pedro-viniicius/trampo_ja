import { type Kysely, sql } from 'kysely';
import type { Migration, MigrationProvider } from 'kysely/migration';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, truncarTabelas } from '../../../test/banco-teste.js';
import {
  ErroDeMigracao,
  ErroTabelaNaoVazia,
  migrarParaOFim,
  removerTabelaSeVazia,
  reverterUma,
} from './migrador.js';

// Tudo neste arquivo roda num esquema próprio, com a tabela de controle das
// migrações também nele, para não tocar nas migrações reais do banco de teste.
const ESQUEMA = 'teste_migrador';

function provedor(migracoes: Record<string, Migration>): MigrationProvider {
  return { getMigrations: async () => migracoes };
}

const criarTabela = (nome: string): Migration => ({
  up: async (db: Kysely<unknown>) => {
    await db.schema
      .withSchema(ESQUEMA)
      .createTable(nome)
      .addColumn('id', 'integer')
      .execute();
  },
  down: async (db: Kysely<unknown>) => {
    await removerTabelaSeVazia(db, `${ESQUEMA}.${nome}`);
  },
});

const MIGRACOES = {
  '0001_alfa': criarTabela('alfa'),
  '0002_beta': criarTabela('beta'),
};

async function tabelasDoEsquema(): Promise<string[]> {
  const { rows } = await sql<{ nome: string }>`
    select table_name as nome from information_schema.tables
    where table_schema = ${ESQUEMA} and table_name not like 'kysely_%'
    order by table_name`.execute(bancoDeTeste());
  return rows.map((r) => r.nome);
}

describe('migrador', () => {
  const db = () => bancoDeTeste();
  const opcoes = { provedor: provedor(MIGRACOES), esquema: ESQUEMA };

  beforeEach(async () => {
    await sql`drop schema if exists ${sql.id(ESQUEMA)} cascade`.execute(db());
    await sql`create schema ${sql.id(ESQUEMA)}`.execute(db());
  });

  afterAll(async () => {
    await sql`drop schema if exists ${sql.id(ESQUEMA)} cascade`.execute(db());
  });

  it('migrarParaOFim aplica as pendentes em ordem e, sem pendentes, não faz nada', async () => {
    expect(await migrarParaOFim(db(), opcoes)).toEqual([
      { nome: '0001_alfa', direcao: 'subiu' },
      { nome: '0002_beta', direcao: 'subiu' },
    ]);
    expect(await tabelasDoEsquema()).toEqual(['alfa', 'beta']);

    expect(await migrarParaOFim(db(), opcoes)).toEqual([]);
  });

  it('reverterUma desfaz só a última e, sem nada aplicado, não faz nada', async () => {
    await migrarParaOFim(db(), opcoes);

    expect(await reverterUma(db(), opcoes)).toEqual([
      { nome: '0002_beta', direcao: 'desceu' },
    ]);
    expect(await tabelasDoEsquema()).toEqual(['alfa']);

    await reverterUma(db(), opcoes);
    expect(await reverterUma(db(), opcoes)).toEqual([]);
    expect(await tabelasDoEsquema()).toEqual([]);
  });

  it('o down aborta se a tabela tem linhas e mantém tabela e dados', async () => {
    await migrarParaOFim(db(), opcoes);
    await sql`insert into ${sql.table(`${ESQUEMA}.beta`)} (id) values (1)`.execute(
      db(),
    );

    const erro = await reverterUma(db(), opcoes).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroDeMigracao);
    expect((erro as ErroDeMigracao).migracao).toBe('0002_beta');
    expect((erro as ErroDeMigracao).codigo).toBe('tabela_nao_vazia');
    expect(await tabelasDoEsquema()).toEqual(['alfa', 'beta']);
  });

  it('removerTabelaSeVazia remove tabela vazia e recusa tabela com linhas', async () => {
    const tabela = `${ESQUEMA}.gama`;
    await sql`create table ${sql.table(tabela)} (id integer)`.execute(db());
    await sql`insert into ${sql.table(tabela)} (id) values (1)`.execute(db());

    await expect(removerTabelaSeVazia(db(), tabela)).rejects.toBeInstanceOf(
      ErroTabelaNaoVazia,
    );
    expect(await tabelasDoEsquema()).toEqual(['gama']);

    await sql`delete from ${sql.table(tabela)}`.execute(db());
    await removerTabelaSeVazia(db(), tabela);
    expect(await tabelasDoEsquema()).toEqual([]);
  });

  it('CA15 — a falha de migração não carrega a mensagem do driver, que pode ter valores', async () => {
    const quebrada = provedor({
      '0001_quebrada': {
        up: async (banco: Kysely<unknown>) => {
          await sql`select ${'maria.silva@exemplo.com'}::integer`.execute(
            banco,
          );
        },
      },
    });

    const erro = await migrarParaOFim(db(), {
      provedor: quebrada,
      esquema: ESQUEMA,
    }).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroDeMigracao);
    expect((erro as ErroDeMigracao).migracao).toBe('0001_quebrada');
    expect((erro as ErroDeMigracao).codigo).toBe('22P02');
    expect(String(erro)).not.toContain('maria');
    expect(JSON.stringify(erro)).not.toContain('maria');
    expect((erro as Error).cause).toBeUndefined();
  });
});

describe('migrações reais: down da 0010 com conta Google', () => {
  // Tabelas de `contas` ligadas por FK, limpas antes e depois.
  const TABELAS = [
    'identidades_externas',
    'tentativas_de_entrada',
    'sessoes',
    'contas',
  ];
  const SUB = '109876543210987654321';
  const EMAIL = 'maria.google@exemplo.com';

  beforeEach(async () => {
    await truncarTabelas(TABELAS);
  });

  afterAll(async () => {
    await truncarTabelas(TABELAS);
  });

  async function versaoAtual(): Promise<string | undefined> {
    const { rows } = await sql<{ nome: string }>`
      select name as nome from kysely_migration
      order by name desc limit 1`.execute(bancoDeTeste());
    return rows[0]?.nome;
  }

  it('reverterUma aborta com o código MIGRACAO_0010_COM_DADOS (o que o migrar mostra), sem o sub nem o e-mail, e a 0010 continua aplicada', async () => {
    const contaId = '0b0e8c1e-4a8f-4e4c-9a55-1f5f0d6d2b11';
    await sql`insert into contas (id, email, senha_hash, criada_em)
      values (${contaId}, ${EMAIL}, null, now())`.execute(bancoDeTeste());
    await sql`insert into identidades_externas (conta_id, provedor, sub, criada_em)
      values (${contaId}, 'google', ${SUB}, now())`.execute(bancoDeTeste());
    // A 0011 (só checks e índices, sem dado) desce antes, para a 0010 ser a
    // última; o `finally` a aplica de novo, para o banco de teste seguir no fim.
    expect(await versaoAtual()).toBe('0011_limites_e_indices');
    await reverterUma(bancoDeTeste());
    try {
      expect(await versaoAtual()).toBe('0010_identidades_externas');

      const erro = await reverterUma(bancoDeTeste()).catch((e: unknown) => e);

      expect(erro).toBeInstanceOf(ErroDeMigracao);
      expect((erro as ErroDeMigracao).migracao).toBe(
        '0010_identidades_externas',
      );
      expect((erro as ErroDeMigracao).codigo).toBe('MIGRACAO_0010_COM_DADOS');
      expect(String(erro)).not.toContain(SUB);
      expect(String(erro)).not.toContain(EMAIL);
      expect(await versaoAtual()).toBe('0010_identidades_externas');
      const { rows } = await sql<{ n: number }>`
        select count(*)::int as n from identidades_externas`.execute(
        bancoDeTeste(),
      );
      expect(rows[0]?.n).toBe(1);
    } finally {
      await migrarParaOFim(bancoDeTeste());
    }
    expect(await versaoAtual()).toBe('0011_limites_e_indices');
  });
});
