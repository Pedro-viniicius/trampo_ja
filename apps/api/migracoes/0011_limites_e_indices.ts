import { type Kysely, sql } from 'kysely';

/**
 * Vistoria de segurança (plano `vistoria-seguranca`, etapa 2): índices para as
 * listas por dono (CA9, CWE-400) e checks de tamanho nos textos livres de
 * `trampos`, `candidaturas` e `servicos` (CA10, CWE-1173), como `perfis`,
 * `mensagens` e `avaliacoes` já têm.
 *
 * - Índices: "Meus trampos" (`listarDoAutor`, página por `(criado_em, id)`) e
 *   as candidaturas do freelancer (`listarCandidaturasDoFreelancer`, o
 *   vínculo de `existeCandidaturaEntre`, a exclusão e a exportação da conta)
 *   filtravam sem índice e varriam a tabela inteira.
 * - Checks: os mesmos limites do domínio (`TITULO_TAMANHO`,
 *   `DESCRICAO_TAMANHO`, `CIDADE_TAMANHO` e `MENSAGEM_TAMANHO` de `trampos`;
 *   `LIMITES_DO_SERVICO`), escritos aqui por extenso para a migração não
 *   mudar se o domínio mudar. O domínio grava o texto em NFC e aparado e mede
 *   em pontos de código, como o `char_length`: o check nunca recusa o que o
 *   domínio aceita. `servicos.cidade` é opcional (D7). A `categoria` não entra:
 *   é um código da lista fechada, não texto livre. Os checks citam só nomes de
 *   coluna; o erro do Postgres não traz o valor da linha.
 * - `down`: remove os índices e os checks, que não guardam dado; nada se perde.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createIndex('trampos_autor_idx')
    .on('trampos')
    .columns(['autor_id', 'criado_em desc', 'id desc'])
    .execute();
  await db.schema
    .createIndex('candidaturas_freelancer_idx')
    .on('candidaturas')
    .columns(['freelancer_id', 'criada_em desc', 'id desc'])
    .execute();

  await sql`alter table trampos
    add constraint trampos_titulo_tamanho
      check (char_length(titulo) between 5 and 80),
    add constraint trampos_descricao_tamanho
      check (char_length(descricao) between 1 and 2000),
    add constraint trampos_cidade_tamanho
      check (char_length(cidade) between 2 and 80)`.execute(db);

  await sql`alter table candidaturas
    add constraint candidaturas_mensagem_tamanho
      check (char_length(mensagem) between 1 and 2000)`.execute(db);

  await sql`alter table servicos
    add constraint servicos_titulo_tamanho
      check (char_length(titulo) between 5 and 80),
    add constraint servicos_descricao_tamanho
      check (char_length(descricao) between 1 and 2000),
    add constraint servicos_cidade_tamanho
      check (cidade is null or char_length(cidade) between 2 and 80)`.execute(
    db,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table servicos
    drop constraint servicos_cidade_tamanho,
    drop constraint servicos_descricao_tamanho,
    drop constraint servicos_titulo_tamanho`.execute(db);
  await sql`alter table candidaturas
    drop constraint candidaturas_mensagem_tamanho`.execute(db);
  await sql`alter table trampos
    drop constraint trampos_cidade_tamanho,
    drop constraint trampos_descricao_tamanho,
    drop constraint trampos_titulo_tamanho`.execute(db);

  await db.schema.dropIndex('candidaturas_freelancer_idx').execute();
  await db.schema.dropIndex('trampos_autor_idx').execute();
}
