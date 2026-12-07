import type { ExpoConfig } from 'expo/config';

// O plugin é CommonJS (o Expo o carrega com `require`) e fica fora de `src/`;
// o jest só procura testes em `src/`, por isso o teste mora aqui.
const plugin = require('../../plugins/sem-miniatura-nos-recentes.js') as {
  (
    config: ExpoConfig,
  ): ExpoConfig & {
    mods?: { android?: { mainActivity?: unknown } };
  };
  inserirNaMainActivity(conteudo: string, linguagem?: string): string;
  LINHA: string;
};
const appJson = require('../../app.json') as { expo: ExpoConfig };

const { inserirNaMainActivity, LINHA } = plugin;

/**
 * Trecho da `MainActivity.kt` gerada pelo `expo prebuild` do SDK 58
 * (`android/app/src/main/java/br/com/trampoja/app/MainActivity.kt`).
 */
const MAIN_ACTIVITY = `package br.com.trampoja.app
import expo.modules.splashscreen.SplashScreenManager

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // setTheme(R.style.AppTheme);
    // @generated begin expo-splashscreen - expo prebuild (DO NOT MODIFY) sync-f3ff59a738c56c9a6119210cb55f0b613eb8b6af
    SplashScreenManager.registerOnActivity(this)
    // @generated end expo-splashscreen
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"

  override fun invokeDefaultOnBackPressed() {
      if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
          super.invokeDefaultOnBackPressed()
          return
      }
      super.invokeDefaultOnBackPressed()
  }
}
`;

/** Quantas vezes `trecho` aparece em `texto`. */
const contar = (texto: string, trecho: string): number =>
  texto.split(trecho).length - 1;

describe('plugin sem-miniatura-nos-recentes (CA12, S-C3)', () => {
  it('insere a chamada logo depois de super.onCreate, com o mesmo recuo', () => {
    const resultado = inserirNaMainActivity(MAIN_ACTIVITY, 'kt');

    expect(LINHA).toBe(
      'if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false)',
    );
    expect(resultado).toContain(
      `    super.onCreate(null)\n    ${LINHA}\n  }\n`,
    );
    expect(contar(resultado, LINHA)).toBe(1);
    // Nada mais muda.
    expect(resultado.replace(`\n    ${LINHA}`, '')).toBe(MAIN_ACTIVITY);
  });

  it('não usa FLAG_SECURE: o print continua permitido', () => {
    expect(inserirNaMainActivity(MAIN_ACTIVITY)).not.toContain('FLAG_SECURE');
  });

  it('é idempotente: rodar de novo não duplica a chamada nem o import', () => {
    const uma = inserirNaMainActivity(MAIN_ACTIVITY);
    const duas = inserirNaMainActivity(uma);
    expect(duas).toBe(uma);
    expect(contar(duas, 'import android.os.Build\n')).toBe(1);
  });

  it('acrescenta o import android.os.Build depois do package, se faltar', () => {
    const semImport = MAIN_ACTIVITY.replace('import android.os.Build\n', '');
    expect(semImport).not.toContain('import android.os.Build\n');

    const resultado = inserirNaMainActivity(semImport);

    expect(
      resultado.startsWith(
        'package br.com.trampoja.app\n\nimport android.os.Build\n',
      ),
    ).toBe(true);
    expect(contar(resultado, 'import android.os.Build\n')).toBe(1);
    expect(contar(resultado, LINHA)).toBe(1);
  });

  it('aceita super.onCreate(savedInstanceState)', () => {
    const resultado = inserirNaMainActivity(
      MAIN_ACTIVITY.replace(
        'super.onCreate(null)',
        'super.onCreate(savedInstanceState)',
      ),
    );
    expect(resultado).toContain(
      `super.onCreate(savedInstanceState)\n    ${LINHA}\n`,
    );
  });

  it.each([
    ['sem super.onCreate', MAIN_ACTIVITY.replace('super.onCreate(null)', '')],
    [
      'com dois super.onCreate',
      MAIN_ACTIVITY.replace(
        'super.onCreate(null)',
        'super.onCreate(null)\n    super.onCreate(null)',
      ),
    ],
    [
      'com super.onCreate no meio de outra expressão',
      MAIN_ACTIVITY.replace(
        'super.onCreate(null)',
        'run { super.onCreate(null) }',
      ),
    ],
  ])('%s, falha com erro claro (falha fechada)', (_caso, conteudo) => {
    expect(() => inserirNaMainActivity(conteudo)).toThrow(
      /^sem-miniatura-nos-recentes: esperava exatamente um super\.onCreate\(\.\.\.\) na MainActivity\.kt/,
    );
  });

  it('sem a linha package e sem o import, falha com erro claro', () => {
    const conteudo = MAIN_ACTIVITY.replace(
      'package br.com.trampoja.app\n',
      '',
    ).replace('import android.os.Build\n', '');
    expect(() => inserirNaMainActivity(conteudo)).toThrow(
      /^sem-miniatura-nos-recentes: não achei a linha package/,
    );
  });

  it('MainActivity em Java falha com erro claro', () => {
    expect(() => inserirNaMainActivity(MAIN_ACTIVITY, 'java')).toThrow(
      /^sem-miniatura-nos-recentes: a MainActivity precisa ser Kotlin/,
    );
  });

  it('o plugin registra a modificação da MainActivity e ela altera o arquivo do prebuild', async () => {
    const base = { name: 'Trampo Já', slug: 'trampo-ja' };
    const config = plugin(base);
    const mod = config.mods?.android?.mainActivity as (
      entrada: Record<string, unknown>,
    ) => Promise<{ modResults: { contents: string } }>;
    expect(typeof mod).toBe('function');

    const saida = await mod({
      ...base,
      modResults: { contents: MAIN_ACTIVITY, language: 'kt', path: 'x.kt' },
      modRequest: {
        platform: 'android',
        modName: 'mainActivity',
        projectRoot: '.',
        platformProjectRoot: '.',
        introspect: false,
      },
    });

    expect(saida.modResults.contents).toBe(
      inserirNaMainActivity(MAIN_ACTIVITY),
    );
  });

  it('está registrado no app.json, junto das permissões bloqueadas (CA11)', () => {
    expect(appJson.expo.plugins).toContain(
      './plugins/sem-miniatura-nos-recentes.js',
    );
    expect(appJson.expo.android?.blockedPermissions).toEqual([
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ]);
  });
});
