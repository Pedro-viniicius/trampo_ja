// Setup comum do Jest, carregado por `setupFiles` em package.json antes de cada arquivo de teste.
// Feather (D53, único conjunto de ícones do app) carrega a fonte de forma assíncrona e quebra no jest;
// aqui vira um marcador com o nome do ícone.
jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { View } = require('react-native');
  const icone = ({ name }: { name: string }) =>
    React.createElement(View, { testID: `icone-${name}` });
  return { Feather: icone };
});

// Login com Google (CA105): nenhum teste usa o SDK nativo. Os testes injetam o fake de
// `src/testes/login-google-falso.ts`, e o adaptador nativo é testado com um pacote falso
// passado por parâmetro. Qualquer uso do pacote real (ler `GoogleSignin`, `statusCodes`...)
// lança. `__esModule` e símbolos respondem sem lançar, para o `import` em si não quebrar.
jest.mock('@react-native-google-signin/google-signin', () => {
  return new Proxy(
    {},
    {
      get(_alvo, chave) {
        if (typeof chave === 'symbol' || chave === '__esModule') {
          return undefined;
        }
        throw new Error(
          `@react-native-google-signin/google-signin usado em teste (${chave}): injete o fake de src/testes/login-google-falso.ts`,
        );
      },
    },
  );
});
