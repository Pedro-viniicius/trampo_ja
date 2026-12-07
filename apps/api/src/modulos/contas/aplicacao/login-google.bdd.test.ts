import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ErroDeRegra,
  ErroIndisponivel,
  ErroProibido,
} from '../../../compartilhado/dominio/erros.js';
import { RelogioFixo } from '../../../compartilhado/dominio/relogio.js';
import {
  DadosDaContaEmMemoria,
  RepositorioDeContasEmMemoria,
  RepositorioDeContasExcluidasEmMemoria,
  RepositorioDeSessoesEmMemoria,
  RepositorioDeTentativasDeEntradaEmMemoria,
} from '../adaptadores/memoria/repositorios-memoria.js';
import { VerificadorGoogleEmMemoria } from '../adaptadores/memoria/verificador-google-memoria.js';
import { Email } from '../dominio/email.js';
import { HasherScrypt } from '../dominio/hasher.js';
import type { ExportacaoV1, IdentidadeGoogle } from '../dominio/portas.js';
import {
  BYTES_DA_CONTA_NA_MEDIDA,
  BYTES_POR_IDENTIDADE_NA_MEDIDA,
  BYTES_POR_SESSAO_NA_MEDIDA,
  type CasosDeUsoDeContas,
  criarCasosDeUsoDeContas,
  IDADE_MAXIMA_DA_REAUTENTICACAO_S,
  type OpcoesDaExportacao,
  TAMANHO_MAXIMO_DO_ID_TOKEN,
  TETO_DA_EXPORTACAO_BYTES,
} from './casos-de-uso.js';

/**
 * Login com Google nos casos de uso (plano `login-google`, CA100–CA104,
 * CA106, CA108). O verificador do ID token é o falso em memória (CA105): os
 * tokens são textos registrados no teste, nada vai à rede.
 */

const EMAIL = 'maria.silva@exemplo.com';
const SENHA = 'segredo-123';
const SUB = '109876543210987654321';
const OUTRO_SUB = '200000000000000000002';
const TOKEN_GOOGLE = 'id-token-da-maria';
const AGORA = '2026-11-19T12:00:00.000Z';

const EM_JSON: OpcoesDaExportacao = { serializar: (e) => JSON.stringify(e) };

async function erroDe(promessa: Promise<unknown>): Promise<Error> {
  try {
    await promessa;
  } catch (erro) {
    return erro as Error;
  }
  throw new Error('era esperada uma recusa');
}

function esperarCodigo(
  erro: Error,
  classe: new (...args: never[]) => Error,
  codigo: string,
): void {
  expect(erro).toBeInstanceOf(classe);
  expect((erro as Error & { codigo: string }).codigo).toBe(codigo);
}

/** O erro não pode levar o `sub`, o e-mail nem o token (CA104). */
function esperarSemDadoPessoal(erro: Error): void {
  for (const texto of [erro.message, JSON.stringify(erro), erro.stack ?? '']) {
    for (const valor of [SUB, EMAIL, TOKEN_GOOGLE]) {
      expect(texto).not.toContain(valor);
    }
  }
}

describe('login com Google (casos de uso)', () => {
  let relogio: RelogioFixo;
  let sessoes: RepositorioDeSessoesEmMemoria;
  let contas: RepositorioDeContasEmMemoria;
  let lapides: RepositorioDeContasExcluidasEmMemoria;
  let tentativas: RepositorioDeTentativasDeEntradaEmMemoria;
  let dados: DadosDaContaEmMemoria;
  let hasher: HasherScrypt;
  let google: VerificadorGoogleEmMemoria;
  let casos: CasosDeUsoDeContas;

  function montar(comGoogle = true): CasosDeUsoDeContas {
    return criarCasosDeUsoDeContas({
      contas,
      sessoes,
      contasExcluidas: lapides,
      tentativasDeEntrada: tentativas,
      hasher,
      relogio,
      dadosDaConta: dados,
      ...(comGoogle ? { verificadorGoogle: google } : {}),
    });
  }

  /** Registra no verificador falso um token emitido agora. */
  function tokenGoogle(
    idToken: string,
    identidade: Partial<IdentidadeGoogle> = {},
  ): string {
    google.registrar(idToken, {
      sub: SUB,
      email: EMAIL,
      emailVerificado: true,
      emitidoEm: relogio.agora(),
      ...identidade,
    });
    return idToken;
  }

  /** Conta só-Google criada pela primeira entrada; devolve id e token. */
  async function contaGoogle(): Promise<{ contaId: string; token: string }> {
    const { token } = await casos.entrarComGoogle({
      idToken: tokenGoogle(TOKEN_GOOGLE),
      aceiteDosTermos: true,
    });
    return { contaId: (await casos.validarSessao(token)) ?? '', token };
  }

  beforeEach(() => {
    relogio = new RelogioFixo(AGORA);
    sessoes = new RepositorioDeSessoesEmMemoria(relogio);
    contas = new RepositorioDeContasEmMemoria(sessoes);
    lapides = new RepositorioDeContasExcluidasEmMemoria();
    tentativas = new RepositorioDeTentativasDeEntradaEmMemoria(contas);
    dados = new DadosDaContaEmMemoria({ contas, sessoes, lapides, relogio });
    hasher = new HasherScrypt({ N: 2 ** 4, r: 8, p: 1 });
    google = new VerificadorGoogleEmMemoria(relogio);
    casos = montar();
  });

  describe('primeira entrada e entradas seguintes (CA100)', () => {
    it('CA100 — Dado um Google sem conta, quando a pessoa entra sem o aceite, então recebe aceite_obrigatorio e nada é criado', async () => {
      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: tokenGoogle(TOKEN_GOOGLE) }),
      );

      esperarCodigo(erro, ErroDeRegra, 'aceite_obrigatorio');
      expect(contas.quantidade).toBe(0);
      expect(contas.quantidadeDeIdentidades).toBe(0);
      expect(sessoes.quantidade).toBe(0);
    });

    it.each([
      ['texto "true"', 'true'],
      ['número 1', 1],
      ['false', false],
      ['null', null],
    ])(
      'CA100 — aceite %s não é aceite: aceite_obrigatorio, sem criar',
      async (_caso, aceiteDosTermos) => {
        const erro = await erroDe(
          casos.entrarComGoogle({
            idToken: tokenGoogle(TOKEN_GOOGLE),
            aceiteDosTermos,
          }),
        );

        esperarCodigo(erro, ErroDeRegra, 'aceite_obrigatorio');
        expect(contas.quantidade).toBe(0);
      },
    );

    it('CA100 — Dado o aceite, quando ela reenvia o mesmo ID token, então a conta é criada sem senha, com a identidade e a sessão, e ela entra (criada)', async () => {
      tokenGoogle(TOKEN_GOOGLE, { email: '  Maria.Silva@Exemplo.COM ' });
      const recusa = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE }),
      );
      esperarCodigo(recusa, ErroDeRegra, 'aceite_obrigatorio');

      const entrada = await casos.entrarComGoogle({
        idToken: TOKEN_GOOGLE,
        aceiteDosTermos: true,
      });

      expect(entrada.criada).toBe(true);
      expect(entrada.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const conta = await contas.buscarPorEmail(Email.criar(EMAIL));
      expect(conta).not.toBeNull();
      expect(conta?.senhaHash).toBeNull();
      expect(await casos.validarSessao(entrada.token)).toBe(conta?.id);
      expect(await contas.listarIdentidades(conta?.id ?? '')).toEqual([
        { provedor: 'google', sub: SUB, vinculadaEm: new Date(AGORA) },
      ]);
      // A entrada com Google não conta no teto de tentativas (D31).
      expect(tentativas.quantidade).toBe(0);
    });

    it('CA100 — Dada a conta já criada, quando a pessoa entra de novo (sem aceite), então recebe outra sessão da mesma conta (não criada)', async () => {
      const { contaId, token } = await contaGoogle();

      const segunda = await casos.entrarComGoogle({ idToken: TOKEN_GOOGLE });

      expect(segunda.criada).toBe(false);
      expect(segunda.token).not.toBe(token);
      expect(await casos.validarSessao(segunda.token)).toBe(contaId);
      expect(contas.quantidade).toBe(1);
      expect(contas.quantidadeDeIdentidades).toBe(1);
    });

    it('D81 — Dado que o e-mail do Google mudou, a conta é achada pelo sub e contas.email não muda', async () => {
      const { contaId } = await contaGoogle();

      const entrada = await casos.entrarComGoogle({
        idToken: tokenGoogle('token-com-email-novo', {
          email: 'maria.nova@exemplo.com',
        }),
      });

      expect(entrada.criada).toBe(false);
      expect(await casos.validarSessao(entrada.token)).toBe(contaId);
      expect((await contas.buscarPorId(contaId))?.email.valor).toBe(EMAIL);
    });
  });

  describe('conta excluída no meio da entrada (R4)', () => {
    /** Erro do driver `pg` na FK de `sessoes` (a conta sumiu). */
    function violacaoDeFk(): Error {
      return Object.assign(
        new Error('insert or update on table "sessoes" violates foreign key'),
        { code: '23503', constraint: 'sessoes_conta_id_fkey' },
      );
    }

    it('R4 — Dada a conta excluída entre a busca pelo sub e a sessão, então 401 token_google_invalido (não 500) e nada é recriado', async () => {
      const { contaId } = await contaGoogle();
      const salvar = sessoes.salvar.bind(sessoes);
      vi.spyOn(sessoes, 'salvar').mockImplementationOnce(async () => {
        await dados.excluirTudo(contaId);
        throw violacaoDeFk();
      });

      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE }),
      );

      esperarCodigo(erro, ErroDeRegra, 'token_google_invalido');
      esperarSemDadoPessoal(erro);
      expect(contas.quantidade).toBe(0);
      expect(contas.quantidadeDeIdentidades).toBe(0);
      // A próxima entrada recomeça como primeira (pede o aceite).
      vi.mocked(sessoes.salvar).mockImplementation(salvar);
      esperarCodigo(
        await erroDe(casos.entrarComGoogle({ idToken: TOKEN_GOOGLE })),
        ErroDeRegra,
        'aceite_obrigatorio',
      );
    });

    it('R4 — falha da sessão com a conta ainda lá sobe como veio (vira 500 na borda)', async () => {
      await contaGoogle();
      vi.spyOn(sessoes, 'salvar').mockRejectedValueOnce(
        new Error('banco fora'),
      );

      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE }),
      );

      expect(erro.message).toBe('banco fora');
    });

    it('R4 — se a nova busca também falhar, sobe o erro original da sessão', async () => {
      await contaGoogle();
      vi.spyOn(sessoes, 'salvar').mockRejectedValueOnce(violacaoDeFk());
      const buscar = contas.buscarPorIdentidade.bind(contas);
      vi.spyOn(contas, 'buscarPorIdentidade')
        .mockImplementationOnce(buscar)
        .mockRejectedValueOnce(new Error('banco fora'));

      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE }),
      );

      expect((erro as Error & { code?: string }).code).toBe('23503');
    });
  });

  describe('verificação do token (CA101)', () => {
    it('CA101 — token que o verificador recusa: token_google_invalido, sem criar nada e sem dado pessoal no erro', async () => {
      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE, aceiteDosTermos: true }),
      );

      esperarCodigo(erro, ErroDeRegra, 'token_google_invalido');
      esperarSemDadoPessoal(erro);
      expect(contas.quantidade).toBe(0);
    });

    it.each([
      ['ausente', undefined],
      ['vazio', ''],
      ['que não é texto', 42],
      ['acima de 4096 caracteres', 'a'.repeat(TAMANHO_MAXIMO_DO_ID_TOKEN + 1)],
    ])(
      'CA101 — token %s: token_google_invalido sem chamar o verificador',
      async (_caso, idToken) => {
        const erro = await erroDe(
          casos.entrarComGoogle({ idToken, aceiteDosTermos: true }),
        );

        esperarCodigo(erro, ErroDeRegra, 'token_google_invalido');
        expect(google.pedidos).toEqual([]);
      },
    );

    it('CA101 — o token de 4096 caracteres ainda vai ao verificador (o teto é inclusivo)', async () => {
      const grande = tokenGoogle('a'.repeat(TAMANHO_MAXIMO_DO_ID_TOKEN));

      const entrada = await casos.entrarComGoogle({
        idToken: grande,
        aceiteDosTermos: true,
      });

      expect(entrada.criada).toBe(true);
    });

    it('CA101 — e-mail não verificado: 403 email_nao_verificado, sem criar nem entrar', async () => {
      const erro = await erroDe(
        casos.entrarComGoogle({
          idToken: tokenGoogle(TOKEN_GOOGLE, { emailVerificado: false }),
          aceiteDosTermos: true,
        }),
      );

      esperarCodigo(erro, ErroProibido, 'email_nao_verificado');
      expect(contas.quantidade).toBe(0);
      expect(sessoes.quantidade).toBe(0);
    });

    it('CA101 — e-mail do token fora do formato: token_google_invalido, sem criar', async () => {
      const erro = await erroDe(
        casos.entrarComGoogle({
          idToken: tokenGoogle(TOKEN_GOOGLE, { email: 'sem-arroba' }),
          aceiteDosTermos: true,
        }),
      );

      esperarCodigo(erro, ErroDeRegra, 'token_google_invalido');
      expect(contas.quantidade).toBe(0);
    });

    it('CA107 — chaves do Google indisponíveis: 503 google_indisponivel com retry-after de 10 s', async () => {
      google.falharCom('indisponivel');

      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE, aceiteDosTermos: true }),
      );

      esperarCodigo(erro, ErroIndisponivel, 'google_indisponivel');
      expect((erro as ErroIndisponivel).tentarDeNovoEmS).toBe(10);
      expect(contas.quantidade).toBe(0);
    });

    it('erro inesperado do verificador sobe como veio (vira 500 na borda)', async () => {
      vi.spyOn(google, 'verificar').mockRejectedValueOnce(new Error('bug'));

      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE, aceiteDosTermos: true }),
      );

      expect(erro.message).toBe('bug');
    });
  });

  describe('sem vínculo automático (CA102, D78)', () => {
    it('CA102 — Dado o e-mail de uma conta com senha, quando a pessoa entra com Google (com aceite), então recebe email_em_uso e a conta com senha não muda', async () => {
      const comSenha = await casos.criarConta({ email: EMAIL, senha: SENHA });
      const contaId = (await casos.validarSessao(comSenha.token)) ?? '';
      const antes = await contas.buscarPorId(contaId);

      const erro = await erroDe(
        casos.entrarComGoogle({
          idToken: tokenGoogle(TOKEN_GOOGLE),
          aceiteDosTermos: true,
        }),
      );

      esperarCodigo(erro, ErroDeRegra, 'email_em_uso');
      esperarSemDadoPessoal(erro);
      expect(contas.quantidade).toBe(1);
      expect(contas.quantidadeDeIdentidades).toBe(0);
      expect(await contas.subDaConta(contaId, 'google')).toBeNull();
      expect((await contas.buscarPorId(contaId))?.senhaHash).toBe(
        antes?.senhaHash,
      );
      // A senha continua valendo e nenhuma sessão nova foi aberta.
      expect(sessoes.quantidade).toBe(1);
      await expect(
        casos.entrar({ email: EMAIL, senha: SENHA }),
      ).resolves.toHaveProperty('token');
    });

    it('CA102 — sem o aceite, o e-mail em uso responde email_em_uso (não pede o aceite à toa)', async () => {
      await casos.criarConta({ email: EMAIL, senha: SENHA });

      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: tokenGoogle(TOKEN_GOOGLE) }),
      );

      esperarCodigo(erro, ErroDeRegra, 'email_em_uso');
    });

    it('CA102 — Dado o e-mail de outra conta Google (outro sub), então email_em_uso e nada é vinculado', async () => {
      const { contaId } = await contaGoogle();

      const erro = await erroDe(
        casos.entrarComGoogle({
          idToken: tokenGoogle('token-de-outro-google', { sub: OUTRO_SUB }),
          aceiteDosTermos: true,
        }),
      );

      esperarCodigo(erro, ErroDeRegra, 'email_em_uso');
      expect(contas.quantidade).toBe(1);
      expect(await contas.listarIdentidades(contaId)).toHaveLength(1);
      expect(await contas.buscarPorIdentidade('google', OUTRO_SUB)).toBeNull();
    });

    it('CA102 — entrar com senha numa conta só-Google: credenciais_invalidas, conferindo contra o hash fictício (mesmo custo) e contando no teto (D31)', async () => {
      const { contaId } = await contaGoogle();
      const verificar = vi.spyOn(hasher, 'verificar');

      const erro = await erroDe(casos.entrar({ email: EMAIL, senha: SENHA }));

      esperarCodigo(erro, ErroDeRegra, 'credenciais_invalidas');
      // Uma derivação, como na senha errada de uma conta com senha.
      expect(verificar).toHaveBeenCalledTimes(1);
      expect(verificar.mock.calls[0]?.[1]).toMatch(/^scrypt\$/);
      expect(tentativas.contagemDe(contaId)).toBe(1);
    });
  });

  describe('confirmação com Google na exclusão e na exportação (CA103)', () => {
    let contaId: string;
    let token: string;

    beforeEach(async () => {
      ({ contaId, token } = await contaGoogle());
    });

    it('CA103 — Dado um token novo do mesmo Google, quando a pessoa exclui a conta, então tudo é apagado, inclusive a identidade (CA104), e a lápide é gravada', async () => {
      relogio.avancar(60 * 60 * 1000);
      const novo = tokenGoogle('token-novo');

      await casos.excluirConta(contaId, { idTokenGoogle: novo });

      expect(dados.exclusoes).toEqual([contaId]);
      expect(await contas.buscarPorId(contaId)).toBeNull();
      expect(contas.quantidadeDeIdentidades).toBe(0);
      expect(await casos.validarSessao(token)).toBeNull();
      expect(lapides.gravadas()).toEqual({
        [contaId]: '2026-11-19T13:00:00.000Z',
      });
      expect(google.pedidos.at(-1)).toEqual({
        idToken: novo,
        idadeMaximaS: IDADE_MAXIMA_DA_REAUTENTICACAO_S,
      });
      expect(IDADE_MAXIMA_DA_REAUTENTICACAO_S).toBe(600);
    });

    it('CA104 — depois da exclusão, o mesmo Google cria uma conta nova (pede o aceite de novo)', async () => {
      await casos.excluirConta(contaId, { idTokenGoogle: TOKEN_GOOGLE });

      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE }),
      );
      esperarCodigo(erro, ErroDeRegra, 'aceite_obrigatorio');
      const nova = await casos.entrarComGoogle({
        idToken: TOKEN_GOOGLE,
        aceiteDosTermos: true,
      });
      expect(nova.criada).toBe(true);
      expect(await casos.validarSessao(nova.token)).not.toBe(contaId);
    });

    it('CA103 — token emitido há mais de 10 min: 403 google_nao_confere, nunca 401, e nada muda', async () => {
      relogio.avancar((IDADE_MAXIMA_DA_REAUTENTICACAO_S + 1) * 1000);

      const erro = await erroDe(
        casos.excluirConta(contaId, { idTokenGoogle: TOKEN_GOOGLE }),
      );

      esperarCodigo(erro, ErroProibido, 'google_nao_confere');
      expect(dados.exclusoes).toEqual([]);
      expect(await casos.validarSessao(token)).toBe(contaId);
    });

    it('CA103 — token de outro Google (outro sub): google_nao_confere, sem excluir nem exportar', async () => {
      const deOutro = tokenGoogle('token-do-joao', {
        sub: OUTRO_SUB,
        email: 'joao@exemplo.com',
      });

      const naExclusao = await erroDe(
        casos.excluirConta(contaId, { idTokenGoogle: deOutro }),
      );
      const naExportacao = await erroDe(
        casos.exportarDados(contaId, { idTokenGoogle: deOutro }, EM_JSON),
      );

      esperarCodigo(naExclusao, ErroProibido, 'google_nao_confere');
      esperarCodigo(naExportacao, ErroProibido, 'google_nao_confere');
      esperarSemDadoPessoal(naExclusao);
      expect(dados.exclusoes).toEqual([]);
      expect(dados.coletas).toEqual([]);
    });

    it.each([
      ['desconhecido', 'token-que-ninguem-registrou'],
      ['vazio', ''],
      ['que não é texto', 7],
      ['acima de 4096 caracteres', 'a'.repeat(TAMANHO_MAXIMO_DO_ID_TOKEN + 1)],
    ])(
      'CA103 — token %s: google_nao_confere (403), nunca token_google_invalido',
      async (_caso, idTokenGoogle) => {
        const erro = await erroDe(
          casos.excluirConta(contaId, { idTokenGoogle }),
        );

        esperarCodigo(erro, ErroProibido, 'google_nao_confere');
        expect(dados.exclusoes).toEqual([]);
      },
    );

    it('CA103 — senha numa conta só-Google: 403 senha_incorreta, conferindo contra o hash fictício', async () => {
      const verificar = vi.spyOn(hasher, 'verificar');

      const erro = await erroDe(casos.excluirConta(contaId, { senha: SENHA }));

      esperarCodigo(erro, ErroProibido, 'senha_incorreta');
      expect(verificar).toHaveBeenCalledTimes(1);
      expect(dados.exclusoes).toEqual([]);
    });

    it('CA103 — senha e token juntos: senha_incorreta, sem verificar nada nem excluir', async () => {
      const erro = await erroDe(
        casos.excluirConta(contaId, {
          senha: SENHA,
          idTokenGoogle: TOKEN_GOOGLE,
        }),
      );

      esperarCodigo(erro, ErroProibido, 'senha_incorreta');
      expect(google.pedidos).toHaveLength(1);
      expect(dados.exclusoes).toEqual([]);
    });

    it('CA103 — Google indisponível na confirmação: 503 google_indisponivel, sem excluir', async () => {
      google.falharCom('indisponivel');

      const erro = await erroDe(
        casos.excluirConta(contaId, { idTokenGoogle: TOKEN_GOOGLE }),
      );

      esperarCodigo(erro, ErroIndisponivel, 'google_indisponivel');
      expect(dados.exclusoes).toEqual([]);
    });

    it('CA103 — conta inexistente com token válido: nao_encontrado', async () => {
      const erro = await erroDe(
        casos.excluirConta('00000000-0000-4000-8000-000000000000', {
          idTokenGoogle: TOKEN_GOOGLE,
        }),
      );

      expect(erro.constructor.name).toBe('ErroNaoEncontrado');
    });

    it('CA104 — exportação confirmada com Google traz identidadesExternas com provedor, sub e data', async () => {
      relogio.avancar(5 * 60 * 1000);

      const exportacao = JSON.parse(
        await casos.exportarDados(
          contaId,
          { idTokenGoogle: tokenGoogle('token-da-exportacao') },
          EM_JSON,
        ),
      ) as ExportacaoV1;

      expect(exportacao.conta).toEqual({
        id: contaId,
        email: EMAIL,
        criadaEm: AGORA,
      });
      expect(exportacao.identidadesExternas).toEqual([
        { provedor: 'google', sub: SUB, vinculadaEm: AGORA },
      ]);
      expect(dados.coletas).toEqual([contaId]);
    });

    it('CA104 — a medida soma 512 bytes por identidade: 1 byte acima do teto recusa com exportacao_grande sem coletar', async () => {
      // Uma sessão (a da primeira entrada) e uma identidade.
      const fixos =
        BYTES_DA_CONTA_NA_MEDIDA +
        BYTES_POR_SESSAO_NA_MEDIDA +
        BYTES_POR_IDENTIDADE_NA_MEDIDA;
      expect(BYTES_POR_IDENTIDADE_NA_MEDIDA).toBe(512);
      dados.medida = TETO_DA_EXPORTACAO_BYTES - fixos + 1;

      const erro = await erroDe(
        casos.exportarDados(contaId, { idTokenGoogle: TOKEN_GOOGLE }, EM_JSON),
      );

      esperarCodigo(erro, ErroDeRegra, 'exportacao_grande');
      expect(dados.coletas).toEqual([]);

      dados.medida = TETO_DA_EXPORTACAO_BYTES - fixos;
      await expect(
        casos.exportarDados(contaId, { idTokenGoogle: TOKEN_GOOGLE }, EM_JSON),
      ).resolves.toContain('"identidadesExternas"');
    });

    it('CA103 — conta com senha confirmando com Google (sem identidade vinculada): google_nao_confere', async () => {
      const comSenha = await casos.criarConta({
        email: 'joao@exemplo.com',
        senha: SENHA,
      });
      const joao = (await casos.validarSessao(comSenha.token)) ?? '';

      const erro = await erroDe(
        casos.excluirConta(joao, { idTokenGoogle: TOKEN_GOOGLE }),
      );

      esperarCodigo(erro, ErroProibido, 'google_nao_confere');
      expect(dados.exclusoes).toEqual([]);
      // E a senha dele continua confirmando normalmente.
      await casos.excluirConta(joao, { senha: SENHA });
      expect(dados.exclusoes).toEqual([joao]);
    });
  });

  describe('sem GOOGLE_CLIENT_IDS (CA106)', () => {
    beforeEach(() => {
      casos = montar(false);
    });

    it('CA106 — a entrada com Google responde 503 google_nao_configurado (retry-after 300), sem consultar nada', async () => {
      const buscar = vi.spyOn(contas, 'buscarPorIdentidade');

      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE, aceiteDosTermos: true }),
      );

      esperarCodigo(erro, ErroIndisponivel, 'google_nao_configurado');
      expect((erro as ErroIndisponivel).tentarDeNovoEmS).toBe(300);
      expect(buscar).not.toHaveBeenCalled();
    });

    it('CA106 — a confirmação com Google responde google_nao_configurado, e a com senha segue como hoje', async () => {
      const { token } = await casos.criarConta({ email: EMAIL, senha: SENHA });
      const contaId = (await casos.validarSessao(token)) ?? '';

      const erro = await erroDe(
        casos.exportarDados(contaId, { idTokenGoogle: TOKEN_GOOGLE }, EM_JSON),
      );
      esperarCodigo(erro, ErroIndisponivel, 'google_nao_configurado');

      const exportacao = JSON.parse(
        await casos.exportarDados(contaId, { senha: SENHA }, EM_JSON),
      ) as ExportacaoV1;
      expect(exportacao.identidadesExternas).toEqual([]);
    });
  });

  describe('primeiras entradas simultâneas (CA108)', () => {
    it('CA108 — Dadas duas primeiras entradas simultâneas com o mesmo sub, então só uma conta é criada e as duas sessões são dela', async () => {
      tokenGoogle(TOKEN_GOOGLE);
      const salvar = vi.spyOn(contas, 'salvarComIdentidade');

      const [a, b] = await Promise.all([
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE, aceiteDosTermos: true }),
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE, aceiteDosTermos: true }),
      ]);

      // As duas passaram da busca e tentaram gravar: a unicidade decidiu.
      expect(salvar).toHaveBeenCalledTimes(2);
      expect(contas.quantidade).toBe(1);
      expect(contas.quantidadeDeIdentidades).toBe(1);
      expect([a.criada, b.criada].sort()).toEqual([false, true]);
      const contaA = await casos.validarSessao(a.token);
      expect(contaA).not.toBeNull();
      expect(await casos.validarSessao(b.token)).toBe(contaA);
    });

    it('CA108 — mesmo sub com e-mails diferentes (a identidade é que colide): a segunda entra na conta da primeira', async () => {
      tokenGoogle('token-a');
      tokenGoogle('token-b', { email: 'maria.outro@exemplo.com' });
      const salvar = vi.spyOn(contas, 'salvarComIdentidade');

      const [a, b] = await Promise.all([
        casos.entrarComGoogle({ idToken: 'token-a', aceiteDosTermos: true }),
        casos.entrarComGoogle({ idToken: 'token-b', aceiteDosTermos: true }),
      ]);

      expect(salvar).toHaveBeenCalledTimes(2);
      expect(contas.quantidade).toBe(1);
      expect([a.criada, b.criada].sort()).toEqual([false, true]);
      expect(await casos.validarSessao(b.token)).toBe(
        await casos.validarSessao(a.token),
      );
    });

    it('CA102/CA108 — corrida perdida para um cadastro com senha do mesmo e-mail: email_em_uso, sem vincular', async () => {
      tokenGoogle(TOKEN_GOOGLE);
      // O cadastro com senha grava entre a checagem do e-mail e a gravação.
      vi.spyOn(contas, 'existeEmail').mockImplementationOnce(async () => {
        await casos.criarConta({ email: EMAIL, senha: SENHA });
        return false;
      });

      const erro = await erroDe(
        casos.entrarComGoogle({ idToken: TOKEN_GOOGLE, aceiteDosTermos: true }),
      );

      esperarCodigo(erro, ErroDeRegra, 'email_em_uso');
      expect(contas.quantidade).toBe(1);
      expect(contas.quantidadeDeIdentidades).toBe(0);
    });
  });
});
