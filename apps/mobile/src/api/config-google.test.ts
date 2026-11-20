import { type AmbienteDoGoogle, configDoGoogle } from './config';

// Valores fictícios no formato de um client ID do Google.
const WEB =
  '123456789012-web0123456789abcdefghijklmnopqrst.apps.googleusercontent.com';
const IOS =
  '123456789012-ios0123456789abcdefghijklmnopqrst.apps.googleusercontent.com';

const ambiente = (web?: string, ios?: string): AmbienteDoGoogle => ({
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: web,
  EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: ios,
});

// Fora do formato `<número>-<id>.apps.googleusercontent.com`.
const INVALIDOS = [
  'id-sentinela',
  `${WEB}.exemplo.com`,
  `https://${WEB}`,
  WEB.toUpperCase(),
  '-abc.apps.googleusercontent.com',
  '123-abc.apps.googleusercontent.com/x',
  '123-abc def.apps.googleusercontent.com',
];

describe('configDoGoogle (CA106)', () => {
  it('no Android, basta o ID Web (aparado); o ID iOS não entra', () => {
    expect(configDoGoogle(ambiente(`  ${WEB}  `), 'android')).toEqual({
      webClientId: WEB,
    });
    expect(configDoGoogle(ambiente(WEB, IOS), 'android')).toEqual({
      webClientId: WEB,
    });
  });

  it('no iOS, exige o ID Web e o ID iOS', () => {
    expect(configDoGoogle(ambiente(WEB, IOS), 'ios')).toEqual({
      webClientId: WEB,
      iosClientId: IOS,
    });
    expect(configDoGoogle(ambiente(WEB), 'ios')).toBeNull();
    expect(configDoGoogle(ambiente(WEB, ''), 'ios')).toBeNull();
    expect(configDoGoogle(ambiente(undefined, IOS), 'ios')).toBeNull();
  });

  it.each([undefined, '', '   '])(
    'sem o ID Web (%j), não há Google em nenhuma plataforma',
    (web) => {
      for (const plataforma of ['android', 'ios', 'web']) {
        expect(configDoGoogle(ambiente(web, IOS), plataforma)).toBeNull();
      }
    },
  );

  it.each(INVALIDOS)(
    'ID fora do formato (%j) desliga o Google, sem lançar',
    (id) => {
      expect(configDoGoogle(ambiente(id), 'android')).toBeNull();
      expect(configDoGoogle(ambiente(WEB, id), 'ios')).toBeNull();
    },
  );

  it('sem argumentos, lê as variáveis por acesso estático e a plataforma do React Native', () => {
    const antes = {
      web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    };
    try {
      delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
      delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
      expect(configDoGoogle()).toBeNull();

      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = WEB;
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = IOS;
      // O jest-expo roda como iOS.
      expect(configDoGoogle()).toEqual({
        webClientId: WEB,
        iosClientId: IOS,
      });
    } finally {
      for (const [chave, valor] of [
        ['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID', antes.web],
        ['EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID', antes.ios],
      ] as const) {
        if (valor === undefined) {
          delete process.env[chave];
        } else {
          process.env[chave] = valor;
        }
      }
    }
  });
});
