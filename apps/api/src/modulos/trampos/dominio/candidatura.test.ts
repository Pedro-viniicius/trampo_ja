import { describe, expect, it } from 'vitest';
import { ErroDeValidacao } from '../../../compartilhado/dominio/erros.js';
import { RelogioFixo } from '../../../compartilhado/dominio/relogio.js';
import {
  copiarCandidatura,
  criarCandidatura,
  lerTexto,
  lerValorEmCentavos,
  VALOR_MAXIMO_CENTAVOS,
} from './candidatura.js';

const relogio = new RelogioFixo('2026-10-20T12:00:00.000Z');

function camposDoErro(fn: () => unknown) {
  try {
    fn();
  } catch (erro) {
    if (erro instanceof ErroDeValidacao) {
      return erro.campos;
    }
    throw erro;
  }
  throw new Error('não lançou');
}

describe('criarCandidatura', () => {
  it('cria pendente com a mensagem aparada', () => {
    const c = criarCandidatura(
      't1',
      'f1',
      { mensagem: '  Posso fazer.  ', valorPropostoCentavos: 5000 },
      relogio,
    );
    expect(c).toMatchObject({
      trampoId: 't1',
      freelancerId: 'f1',
      mensagem: 'Posso fazer.',
      valorPropostoCentavos: 5000,
      status: 'pendente',
    });
    expect(c.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(c.criadaEm.toISOString()).toBe('2026-10-20T12:00:00.000Z');
  });

  it('junta os campos inválidos num só erro, sem o valor informado', () => {
    const campos = camposDoErro(() =>
      criarCandidatura(
        't1',
        'f1',
        { mensagem: '   ', valorPropostoCentavos: 0 },
        relogio,
      ),
    );
    expect(campos).toEqual([
      { campo: 'mensagem', motivo: 'obrigatorio' },
      { campo: 'valorPropostoCentavos', motivo: 'invalido' },
    ]);
  });

  it('CA8 — aceita mensagem com quebras de linha e emoji com ZWJ', () => {
    const familia = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
    const mensagem = `Olá!\nPosso começar amanhã.\r\nAbraço da família ${familia}`;
    const c = criarCandidatura(
      't1',
      'f1',
      { mensagem, valorPropostoCentavos: 5000 },
      relogio,
    );
    expect(c.mensagem).toBe(mensagem);
  });

  it.each([
    ['nulo', '\u0000'],
    ['bidi override', '\u202e'],
    ['isolate', '\u2066'],
    ['espaço de largura zero', '\u200b'],
    ['BOM', '\ufeff'],
    ['controle C1', '\u0085'],
  ])('CA8 — recusa mensagem com %s, com invalido', (_nome, caractere) => {
    const campos = camposDoErro(() =>
      criarCandidatura(
        't1',
        'f1',
        { mensagem: `Posso${caractere} fazer`, valorPropostoCentavos: 1 },
        relogio,
      ),
    );
    expect(campos).toEqual([{ campo: 'mensagem', motivo: 'invalido' }]);
  });

  it('recusa mensagem acima de 2000 caracteres', () => {
    const campos = camposDoErro(() =>
      criarCandidatura(
        't1',
        'f1',
        { mensagem: 'a'.repeat(2001), valorPropostoCentavos: 1 },
        relogio,
      ),
    );
    expect(campos).toEqual([{ campo: 'mensagem', motivo: 'tamanho' }]);
  });
});

describe('lerTexto', () => {
  it('trata ausente, vazio, tipo errado e tamanho', () => {
    expect(lerTexto(undefined, 'curto', 1, 5)).toEqual({
      ok: false,
      motivo: 'obrigatorio',
    });
    expect(lerTexto(null, 'curto', 1, 5)).toEqual({
      ok: false,
      motivo: 'obrigatorio',
    });
    expect(lerTexto('  ', 'curto', 1, 5)).toEqual({
      ok: false,
      motivo: 'obrigatorio',
    });
    expect(lerTexto(42, 'curto', 1, 5)).toEqual({
      ok: false,
      motivo: 'invalido',
    });
    expect(lerTexto('abcdef', 'curto', 1, 5)).toEqual({
      ok: false,
      motivo: 'tamanho',
    });
    expect(lerTexto('a', 'curto', 2, 5)).toEqual({
      ok: false,
      motivo: 'tamanho',
    });
    expect(lerTexto(' abcde ', 'curto', 2, 5)).toEqual({
      ok: true,
      valor: 'abcde',
    });
  });

  it('conta pontos de código, não unidades UTF-16', () => {
    expect(lerTexto('😀😀', 'curto', 2, 2)).toEqual({
      ok: true,
      valor: '😀😀',
    });
  });

  it('recusa caractere nulo, em qualquer posição, com invalido', () => {
    for (const texto of ['oi\u0000oi', '\u0000abc', 'abc\u0000', '\u0000']) {
      for (const tipo of ['curto', 'longo'] as const) {
        expect(lerTexto(texto, tipo, 1, 50)).toEqual({
          ok: false,
          motivo: 'invalido',
        });
      }
    }
  });

  it('CA8 — campo curto recusa quebra de linha, bidi e invisíveis; o longo aceita quebra de linha e ZWJ', () => {
    expect(lerTexto('Linha\num', 'curto', 1, 50)).toEqual({
      ok: false,
      motivo: 'invalido',
    });
    expect(lerTexto('Linha\num', 'longo', 1, 50)).toEqual({
      ok: true,
      valor: 'Linha\num',
    });
    expect(lerTexto('\u200b\u200b\u200b', 'curto', 1, 50)).toEqual({
      ok: false,
      motivo: 'invalido',
    });
    for (const tipo of ['curto', 'longo'] as const) {
      expect(lerTexto('Pintura \u202egnp.exe', tipo, 1, 50)).toEqual({
        ok: false,
        motivo: 'invalido',
      });
    }
  });

  it('CA8 — normaliza em NFC antes de medir e de devolver', () => {
    // "é" em NFD (e + acento) são 2 pontos de código; em NFC, 1.
    const nfd = 'cafe\u0301s';
    expect(lerTexto(nfd, 'curto', 5, 5)).toEqual({
      ok: true,
      valor: 'caf\u00e9s',
    });
  });
});

describe('lerValorEmCentavos', () => {
  it('aceita só inteiro entre 1 e o teto do banco', () => {
    expect(lerValorEmCentavos(1)).toEqual({ ok: true, valor: 1 });
    expect(lerValorEmCentavos(VALOR_MAXIMO_CENTAVOS)).toMatchObject({
      ok: true,
    });
    for (const ruim of [
      0,
      -5,
      1.5,
      '100',
      Number.NaN,
      Number.POSITIVE_INFINITY,
      VALOR_MAXIMO_CENTAVOS + 1,
    ]) {
      expect(lerValorEmCentavos(ruim)).toEqual({
        ok: false,
        motivo: 'invalido',
      });
    }
    expect(lerValorEmCentavos(undefined)).toEqual({
      ok: false,
      motivo: 'obrigatorio',
    });
  });
});

describe('copiarCandidatura', () => {
  it('devolve cópia com a data independente', () => {
    const original = criarCandidatura(
      't1',
      'f1',
      { mensagem: 'oi', valorPropostoCentavos: 10 },
      relogio,
    );
    const copia = copiarCandidatura(original);
    copia.criadaEm.setUTCFullYear(2000);
    expect(original.criadaEm.getUTCFullYear()).toBe(2026);
  });
});
