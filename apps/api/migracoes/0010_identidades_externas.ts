import { type Kysely, sql } from 'kysely';

/**
 * Módulo `contas`, login com Google (ADR-012, plano `login-google`).
 *
 * - `contas.senha_hash` passa a aceitar `null`: a conta criada pelo Google não
 *   tem senha (D81). A entrada por senha numa conta dessas confere contra o
 *   hash fictício e recusa (CA102).
 * - `identidades_externas` liga a conta à identidade do provedor. O `sub` é
 *   dado pessoal (CA104): sai na exportação e é apagado na exclusão.
 *   - PK `(provedor, sub)`: a mesma conta Google nunca vira duas contas, nem
 *     em duas primeiras entradas simultâneas (CA108). O repositório reconhece
 *     a violação (23505) por `identidades_externas_pkey`.
 *   - Unique `(conta_id, provedor)`: uma identidade por provedor em cada conta.
 *   - FK para `contas` com `on delete cascade` (mesmo módulo, como `sessoes`).
 *   - O check do provedor só aceita `google`; o Sign in with Apple entra
 *     trocando só esse check.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table contas alter column senha_hash drop not null`.execute(
    db,
  );

  await db.schema
    .createTable('identidades_externas')
    .addColumn('conta_id', 'uuid', (coluna) =>
      coluna.notNull().references('contas.id').onDelete('cascade'),
    )
    .addColumn('provedor', 'text', (coluna) => coluna.notNull())
    .addColumn('sub', 'text', (coluna) => coluna.notNull())
    .addColumn('criada_em', 'timestamptz', (coluna) => coluna.notNull())
    .addPrimaryKeyConstraint('identidades_externas_pkey', ['provedor', 'sub'])
    .addUniqueConstraint('identidades_externas_conta_provedor_key', [
      'conta_id',
      'provedor',
    ])
    .addCheckConstraint(
      'identidades_externas_provedor_valido',
      sql`provedor in ('google')`,
    )
    .addCheckConstraint(
      'identidades_externas_sub_tamanho',
      sql`char_length(sub) between 1 and 255`,
    )
    .execute();

  await db.schema
    .createIndex('identidades_externas_conta_id_idx')
    .on('identidades_externas')
    .column('conta_id')
    .execute();
}

/**
 * Erro do `down` com conta Google gravada. A mensagem é fixa, sem nenhum valor
 * de linha; o `code` aparece na saída do `migrar` (via `ErroDeMigracao`).
 */
class ErroDownComContasGoogle extends Error {
  readonly code = 'MIGRACAO_0010_COM_DADOS';

  constructor() {
    super(
      '0010: há contas sem senha ou identidades externas; o down não apaga nem converte dados (exclua essas contas antes, D25)',
    );
    this.name = 'ErroDownComContasGoogle';
  }
}

/**
 * Trava `contas` e `identidades_externas` (o `lock` exige transação; fora de
 * uma, abre a própria) e confere que não há conta sem senha nem identidade
 * gravada. Só então remove a tabela e volta o NOT NULL. Com dados, aborta
 * antes de mudar qualquer coisa: as contas Google precisam ser excluídas
 * antes (o que apaga os dados delas).
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  if (!db.isTransaction) {
    await db.transaction().execute((trx) => down(trx));
    return;
  }
  await sql`lock table contas, identidades_externas in access exclusive mode`.execute(
    db,
  );
  const { rows } = await sql<{ tem_dados: boolean }>`select
      exists (select 1 from contas where senha_hash is null)
      or exists (select 1 from identidades_externas) as tem_dados`.execute(db);
  if (rows[0]?.tem_dados !== false) {
    throw new ErroDownComContasGoogle();
  }

  await db.schema.dropTable('identidades_externas').execute();
  await sql`alter table contas alter column senha_hash set not null`.execute(
    db,
  );
}
