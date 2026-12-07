import { Slot } from 'expo-router';
import { screen } from 'expo-router/testing-library';
import Entrada from '../app/(publico)/entrada';
import { textos } from '../textos/pt-BR';
import { renderRouter } from './render-router';
import { criarProvedores } from './renderizar';

describe('sanidade do app', () => {
  it('renderiza a entrada pela rota /entrada', async () => {
    // A Entrada usa a sessão e o login com Google (etapa 12 do login-google):
    // os provedores com fakes vêm no layout raiz.
    const { wrapper: Provedores } = criarProvedores();
    await renderRouter(
      {
        _layout: () => (
          <Provedores>
            <Slot />
          </Provedores>
        ),
        '(publico)/entrada': Entrada,
      },
      { initialUrl: '/entrada' },
    );

    expect(await screen.findByText(textos.entrada.frase)).toBeTruthy();
  });
});
