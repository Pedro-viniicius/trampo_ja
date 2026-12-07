import { describe, expect, it } from 'vitest';
import {
  normalizarTexto,
  prepararTexto,
  textoCurtoInvalido,
  textoInvalido,
  textoLongoInvalido,
} from './texto.js';

describe('normalizarTexto', () => {
  it.each([
    ['  São   PAULO ', 'sao paulo'],
    ['Içara', 'icara'],
    ['Coração\tde\nJesus', 'coracao de jesus'],
    ['ÁÉÍÓÚ âêô ãõ à ü ñ', 'aeiou aeo ao a u n'],
    ['Belo Horizonte', 'belo horizonte'],
    ['pedreiro', 'pedreiro'],
    ['', ''],
    ['   ', ''],
  ])('normaliza %j para %j', (entrada, esperado) => {
    expect(normalizarTexto(entrada)).toBe(esperado);
  });

  it('trata da mesma forma o acento composto e o decomposto', () => {
    const composto = 'São';
    const decomposto = 'São';
    expect(normalizarTexto(composto)).toBe(normalizarTexto(decomposto));
  });

  it('é idempotente', () => {
    const uma = normalizarTexto('  Florianópolis  -  SC ');
    expect(normalizarTexto(uma)).toBe(uma);
  });
});

// Família com ZWJ: homem + ZWJ + mulher + ZWJ + menina.
const FAMILIA = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';

/** Proibidos nos dois tipos de texto (CA8). */
const PROIBIDOS_SEMPRE: readonly [string, string][] = [
  ['nulo', '\u0000'],
  ['controle C0', '\u0001'],
  ['ESC', '\u001b'],
  ['DEL', '\u007f'],
  ['controle C1', '\u0085'],
  ['controle C1 no fim da faixa', '\u009f'],
  ['hífen suave', '\u00ad'],
  ['marca de letra árabe', '\u061c'],
  ['espaço de largura zero', '\u200b'],
  ['marca LTR', '\u200e'],
  ['marca RTL', '\u200f'],
  ['LRE', '\u202a'],
  ['RLE', '\u202b'],
  ['PDF', '\u202c'],
  ['LRO', '\u202d'],
  ['RLO', '\u202e'],
  ['word joiner', '\u2060'],
  ['invisível U+2064', '\u2064'],
  ['LRI', '\u2066'],
  ['RLI', '\u2067'],
  ['FSI', '\u2068'],
  ['PDI', '\u2069'],
  ['BOM', '\ufeff'],
];

/** Aceitos no texto longo, recusados no campo de uma linha. */
const SO_NO_LONGO: readonly [string, string][] = [
  ['quebra de linha', '\n'],
  ['retorno de carro', '\r'],
  ['tab', '\t'],
  ['ZWJ', '\u200d'],
  ['ZWNJ', '\u200c'],
  ['separador de linha', '\u2028'],
  ['separador de parágrafo', '\u2029'],
];

/** Aceitos nos dois. */
const ACEITOS: readonly string[] = [
  'pintura',
  'São Paulo',
  'Coração de Jesus 😀',
  'Pintura & reforma (2 cômodos) — R$ 50,00!',
  'Ação ❤️ com seletor de variação',
  'Ünïcödé ñ ç ß',
  '中文 العربية עברית',
  '\\0 e \\n escritos com barra',
  'espaço\u00a0inquebrável',
];

describe('textoCurtoInvalido (CA8)', () => {
  it.each(PROIBIDOS_SEMPRE)('recusa %s', (_nome, caractere) => {
    expect(textoCurtoInvalido(caractere)).toBe(true);
    expect(textoCurtoInvalido(`Pin${caractere}tura`)).toBe(true);
  });

  it.each(SO_NO_LONGO)('recusa %s, que só o texto longo aceita', (_nome, c) => {
    expect(textoCurtoInvalido(`Linha um${c}linha dois`)).toBe(true);
  });

  it('recusa nome só de espaço de largura zero', () => {
    expect(textoCurtoInvalido('\u200b\u200b\u200b')).toBe(true);
  });

  it.each([
    ['família', FAMILIA],
    ['mecânico 👨‍🔧', '\u{1F468}\u200D\u{1F527}'],
    ['cozinheira 👩‍🍳', '\u{1F469}\u200D\u{1F373}'],
    ['operária com FE0F 👷‍♀️', '\u{1F477}\u200D\u2640\uFE0F'],
    ['bandeira arco-íris 🏳️‍🌈', '\u{1F3F3}\uFE0F\u200D\u{1F308}'],
    ['tom de pele 👩🏽‍💻', '\u{1F469}\u{1F3FD}\u200D\u{1F4BB}'],
    ['tom de pele e FE0F', '\u{1F575}\u{1F3FD}\uFE0F\u200D\u2642\uFE0F'],
  ])('aceita ZWJ entre emojis num campo de uma linha: %s', (_nome, emoji) => {
    expect(textoCurtoInvalido(`Maria ${emoji}`)).toBe(false);
    expect(textoCurtoInvalido(emoji)).toBe(false);
  });

  it.each([
    ['ZWJ solto', '\u200D'],
    ['só ZWJ', '\u200D\u200D\u200D'],
    ['entre letras', 'a\u200Db'],
    ['no começo, antes de emoji', '\u200D\u{1F527}'],
    ['no fim, depois de emoji', '\u{1F468}\u200D'],
    ['entre emoji e letra', '\u{1F468}\u200Da'],
    ['entre letra e emoji', 'a\u200D\u{1F527}'],
    ['dois ZWJ seguidos entre emojis', '\u{1F468}\u200D\u200D\u{1F527}'],
    ['só modificadores antes', '\uFE0F\u{1F3FD}\u200D\u{1F527}'],
    [
      'três modificadores antes',
      '\u{1F469}\uFE0F\u{1F3FD}\uFE0F\u200D\u{1F4BB}',
    ],
    ['espaço entre o emoji e o ZWJ', '\u{1F468} \u200D\u{1F527}'],
  ])('recusa ZWJ fora de emoji num campo de uma linha: %s', (_nome, texto) => {
    expect(textoCurtoInvalido(texto)).toBe(true);
  });

  it('ZWNJ continua recusado no campo de uma linha, mesmo entre emojis', () => {
    expect(textoCurtoInvalido('\u{1F468}\u200C\u{1F527}')).toBe(true);
  });

  it('texto enorme de ZWJ entre emojis termina rápido (sem ReDoS)', () => {
    const longo = `${'\u{1F468}\u200D'.repeat(50_000)}\u{1F527}`;
    const inicio = performance.now();
    expect(textoCurtoInvalido(longo)).toBe(false);
    expect(textoCurtoInvalido(`${longo}\u200D`)).toBe(true);
    expect(performance.now() - inicio).toBeLessThan(1000);
  });

  it.each(ACEITOS)('aceita %j', (texto) => {
    expect(textoCurtoInvalido(texto)).toBe(false);
  });

  it('aceita texto vazio ou só de espaços (o leitor decide se é obrigatório)', () => {
    expect(textoCurtoInvalido('')).toBe(false);
    expect(textoCurtoInvalido('   ')).toBe(false);
  });
});

describe('textoLongoInvalido (CA8)', () => {
  it.each(PROIBIDOS_SEMPRE)('recusa %s', (_nome, caractere) => {
    expect(textoLongoInvalido(caractere)).toBe(true);
    expect(textoLongoInvalido(`Olá,\nTudo${caractere} bem?`)).toBe(true);
  });

  it.each(SO_NO_LONGO)('aceita %s', (_nome, caractere) => {
    expect(textoLongoInvalido(`Linha um${caractere}linha dois`)).toBe(false);
  });

  it('aceita quebras de linha e emoji com ZWJ juntos', () => {
    expect(
      textoLongoInvalido(`Oi!\r\nA família ${FAMILIA} agradece.\n\t-`),
    ).toBe(false);
  });

  it.each(ACEITOS)('aceita %j', (texto) => {
    expect(textoLongoInvalido(texto)).toBe(false);
  });
});

describe('textoInvalido', () => {
  it('escolhe a régua pelo tipo do campo', () => {
    expect(textoInvalido('um\ndois', 'curto')).toBe(true);
    expect(textoInvalido('um\ndois', 'longo')).toBe(false);
    expect(textoInvalido('a\u200Db', 'curto')).toBe(true);
    expect(textoInvalido('a\u200Db', 'longo')).toBe(false);
    expect(textoInvalido('\u202e', 'longo')).toBe(true);
  });
});

describe('prepararTexto', () => {
  it('normaliza em NFC e apara as pontas', () => {
    const decomposto = '  Sa\u0303o Paulo\n';
    expect(prepararTexto(decomposto)).toBe('S\u00e3o Paulo');
    expect([...prepararTexto(decomposto)]).toHaveLength(9);
  });

  it('não é NFKC: ligadura e largura cheia ficam como vieram', () => {
    expect(prepararTexto('\ufb01m \uff21')).toBe('\ufb01m \uff21');
  });

  it('preserva as quebras de linha do meio', () => {
    expect(prepararTexto('  um\ndois  ')).toBe('um\ndois');
  });
});
