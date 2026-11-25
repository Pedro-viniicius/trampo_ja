/**
 * Normaliza texto para comparação e busca (`cidade_normalizada`, `texto_busca`):
 * minúsculas, sem acento, espaços colapsados em um só e aparados nas pontas.
 *
 * Exemplo: `'  São   PAULO '` vira `'sao paulo'`.
 */
export function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/*
 * Caracteres que não podem entrar nos textos livres (CA8; CWE-176 e CWE-451):
 *
 * - controles C0 e C1 (`\p{Cc}`), que incluem o nulo (`\u0000`), que o
 *   Postgres não guarda em `text` nem aceita como parâmetro (a query falharia
 *   com 500);
 * - marcas e controles de direção (bidi): U+061C, U+200E, U+200F, U+202A a
 *   U+202E e U+2066 a U+2069, que invertem a ordem do que aparece na tela
 *   (ex.: um título que se passa por outro);
 * - invisíveis de largura zero: U+200B, U+200C, U+200D, U+2060 a U+2064 e
 *   U+FEFF, e o hífen suave U+00AD, que deixam um nome "vazio" ou duas grafias
 *   iguais na tela e diferentes no banco.
 *
 * O campo de uma linha também recusa os separadores de linha e parágrafo
 * (U+2028 e U+2029) e só aceita o ZWJ (U+200D) entre dois emojis
 * (`zwjForaDeEmoji`). O texto longo aceita quebra de linha (`\n`, `\r`), tab e
 * os dois que montam emoji e escrita (U+200D, ZWJ, de 👨‍👩‍👧, e U+200C, ZWNJ)
 * em qualquer lugar.
 */
const PROIBIDOS_EM_TEXTO_CURTO =
  /[\p{Cc}\u00AD\u061C\u200B\u200C\u200E\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/u;
const PROIBIDOS_EM_TEXTO_LONGO =
  /[^\P{Cc}\t\n\r]|[\u00AD\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/u;

const ZWJ = 0x200d;
const SELETOR_EMOJI = 0xfe0f;
const PICTOGRAFICO = /^\p{Extended_Pictographic}$/u;

function ehPictografico(pontoDeCodigo: number | undefined): boolean {
  return (
    pontoDeCodigo !== undefined &&
    PICTOGRAFICO.test(String.fromCodePoint(pontoDeCodigo))
  );
}

/** Modificador que pode vir entre o emoji e o ZWJ: U+FE0F ou tom de pele. */
function ehModificadorDeEmoji(pontoDeCodigo: number | undefined): boolean {
  return (
    pontoDeCodigo === SELETOR_EMOJI ||
    (pontoDeCodigo !== undefined &&
      pontoDeCodigo >= 0x1f3fb &&
      pontoDeCodigo <= 0x1f3ff)
  );
}

/**
 * Verdadeiro se algum ZWJ (U+200D) do texto não está entre dois emojis. Antes
 * dele, um `\p{Extended_Pictographic}` seguido de até dois modificadores
 * (U+FE0F e tom de pele U+1F3FB a U+1F3FF, em qualquer ordem); depois, outro
 * `\p{Extended_Pictographic}` (que inclui ♀, ♂ e ⚕). Assim passam 👨‍🔧, 👷‍♀️,
 * 🏳️‍🌈 e 👩🏽‍💻, e não passam o ZWJ solto, entre letras, no começo ou no fim.
 * Um laço só pelos pontos de código, sem regex que possa voltar atrás (ReDoS).
 */
function zwjForaDeEmoji(texto: string): boolean {
  if (!texto.includes('\u200d')) {
    return false;
  }
  const pontos = Array.from(texto, (c) => c.codePointAt(0) ?? 0);
  for (let i = 0; i < pontos.length; i += 1) {
    if (pontos[i] !== ZWJ) {
      continue;
    }
    let antes = i - 1;
    for (
      let pulos = 0;
      pulos < 2 && ehModificadorDeEmoji(pontos[antes]);
      pulos += 1
    ) {
      antes -= 1;
    }
    if (!ehPictografico(pontos[antes]) || !ehPictografico(pontos[i + 1])) {
      return true;
    }
  }
  return false;
}

/**
 * Verdadeiro se o texto de uma linha (nome, cidade, título, habilidade) tem
 * caractere proibido: controle (inclusive `\n` e o nulo), bidi, invisível de
 * largura zero (o ZWJ só entre dois emojis, como em 👩‍🍳) ou hífen suave. Os
 * leitores o recusam com `invalido`.
 */
export function textoCurtoInvalido(texto: string): boolean {
  return PROIBIDOS_EM_TEXTO_CURTO.test(texto) || zwjForaDeEmoji(texto);
}

/**
 * Verdadeiro se o texto longo (descrição, mensagem, comentário) tem caractere
 * proibido. Aceita `\n`, `\r`, `\t`, ZWJ e ZWNJ; recusa os demais controles
 * (inclusive o nulo), bidi, os outros invisíveis e o hífen suave. Os leitores
 * o recusam com `invalido`.
 */
export function textoLongoInvalido(texto: string): boolean {
  return PROIBIDOS_EM_TEXTO_LONGO.test(texto);
}

/** Campo de uma linha (nome, cidade, título, habilidade) ou texto longo. */
export type TipoDeTexto = 'curto' | 'longo';

/** `textoCurtoInvalido` ou `textoLongoInvalido`, conforme o tipo do campo. */
export function textoInvalido(texto: string, tipo: TipoDeTexto): boolean {
  return tipo === 'curto'
    ? textoCurtoInvalido(texto)
    : textoLongoInvalido(texto);
}

/**
 * Forma gravada de um texto livre já aceito: em NFC (a mesma letra digitada
 * em teclados diferentes, "é" composto ou "e" + acento, vira o mesmo texto e
 * conta o mesmo tamanho) e aparado nas pontas. Os leitores medem o tamanho
 * sobre esta forma, em pontos de código, como o `char_length` dos checks.
 */
export function prepararTexto(texto: string): string {
  return texto.normalize('NFC').trim();
}
