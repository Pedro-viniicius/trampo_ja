/**
 * Config plugin local (S-C3, MASVS-PLATFORM-3): no Android 13 ou mais novo,
 * a tela de apps recentes mostra o ícone do app em vez de uma miniatura da
 * última tela, que podia trazer mensagens, propostas ou dados do perfil.
 *
 * Não usa `FLAG_SECURE`: a pessoa continua podendo tirar print (decisão do
 * dono). Só desliga a miniatura (`Activity.setRecentsScreenshotEnabled`,
 * API 33).
 *
 * Insere a chamada logo depois de `super.onCreate(...)` na `MainActivity.kt`
 * gerada pelo `expo prebuild` e garante o `import android.os.Build`. Rodar de
 * novo não duplica nada. Se a `MainActivity` não tiver o formato esperado, o
 * prebuild falha com erro claro (falha fechada): passar calado deixaria o
 * release com a miniatura.
 *
 * CommonJS de propósito: o Expo carrega plugins locais com `require`.
 */
const { withMainActivity } = require('expo/config-plugins');

/** Linha inserida (sem o recuo). */
const LINHA =
  'if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false)';

/** `super.onCreate(...)` sozinho na linha, com o recuo no grupo 1. */
const SUPER_ON_CREATE = /^([ \t]*)super\.onCreate\([^)\n]*\)[ \t]*;?[ \t]*$/gm;

/** `import android.os.Build` já presente. */
const IMPORT_DO_BUILD = /^import android\.os\.Build[ \t]*$/m;

/** Linha `package ...` da Kotlin, onde o import entra depois. */
const PACOTE = /^package [\w.]+[ \t]*$/m;

const PREFIXO_DO_ERRO = 'sem-miniatura-nos-recentes:';

/**
 * Devolve o conteúdo da `MainActivity.kt` com a chamada e o import. Função
 * pura, exportada para o teste. Lança `Error` se o conteúdo não for Kotlin
 * ou não tiver exatamente um `super.onCreate(...)` e uma linha `package`.
 *
 * @param {string} conteudo
 * @param {string} [linguagem] `modResults.language` do Expo (`kt` ou `java`)
 * @returns {string}
 */
function inserirNaMainActivity(conteudo, linguagem = 'kt') {
  if (linguagem !== 'kt') {
    throw new Error(
      `${PREFIXO_DO_ERRO} a MainActivity precisa ser Kotlin (.kt); revise o plugin para a linguagem "${linguagem}"`,
    );
  }
  let resultado = conteudo;

  if (!resultado.includes(LINHA)) {
    const chamadas = [...resultado.matchAll(SUPER_ON_CREATE)];
    if (chamadas.length !== 1) {
      throw new Error(
        `${PREFIXO_DO_ERRO} esperava exatamente um super.onCreate(...) na MainActivity.kt e achei ${chamadas.length}; o formato gerado pelo expo prebuild mudou, revise o plugin`,
      );
    }
    const [chamada] = chamadas;
    const recuo = chamada[1];
    const fim = chamada.index + chamada[0].length;
    resultado = `${resultado.slice(0, fim)}\n${recuo}${LINHA}${resultado.slice(fim)}`;
  }

  if (!IMPORT_DO_BUILD.test(resultado)) {
    const pacote = PACOTE.exec(resultado);
    if (pacote === null) {
      throw new Error(
        `${PREFIXO_DO_ERRO} não achei a linha package na MainActivity.kt para pôr o import android.os.Build; revise o plugin`,
      );
    }
    const fim = pacote.index + pacote[0].length;
    resultado = `${resultado.slice(0, fim)}\n\nimport android.os.Build${resultado.slice(fim)}`;
  }

  return resultado;
}

/**
 * O plugin: registra a modificação da `MainActivity` no prebuild.
 *
 * @param {import('expo/config').ExpoConfig} config
 */
function semMiniaturaNosRecentes(config) {
  return withMainActivity(config, (configComMod) => {
    configComMod.modResults.contents = inserirNaMainActivity(
      configComMod.modResults.contents,
      configComMod.modResults.language,
    );
    return configComMod;
  });
}

module.exports = semMiniaturaNosRecentes;
module.exports.inserirNaMainActivity = inserirNaMainActivity;
module.exports.LINHA = LINHA;
