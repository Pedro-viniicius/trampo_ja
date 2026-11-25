import { describe, expect, it } from 'vitest';
import {
  type CampoInvalido,
  ErroDeValidacao,
} from '../../../compartilhado/dominio/erros.js';
import {
  type ContextoDeCriacao,
  criarServico,
  type EntradaDeServico,
  editarServico,
  LIMITES_DO_SERVICO,
} from './servico.js';

const CONTEXTO: ContextoDeCriacao = {
  id: '11111111-1111-4111-8111-111111111111',
  autorId: 'autor-1',
  agora: new Date('2026-10-20T12:00:00.000Z'),
};

const VALIDA: EntradaDeServico = {
  titulo: 'Eletricista residencial',
  descricao: 'Instalação e conserto de tomadas, chuveiros e quadros.',
  categoria: 'reformas',
  cidade: 'São Paulo',
  precoBaseCentavos: 15000,
};

function camposDoErro(entrada: EntradaDeServico | null | undefined) {
  try {
    criarServico(entrada, CONTEXTO);
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroDeValidacao);
    return (erro as ErroDeValidacao).campos;
  }
  throw new Error('esperava ErroDeValidacao');
}

describe('criarServico', () => {
  it('cria um serviço ativo com texto de busca e cidade normalizados', () => {
    const servico = criarServico(VALIDA, CONTEXTO);
    expect(servico).toEqual({
      id: CONTEXTO.id,
      autorId: 'autor-1',
      titulo: 'Eletricista residencial',
      descricao: 'Instalação e conserto de tomadas, chuveiros e quadros.',
      categoria: 'reformas',
      cidade: 'São Paulo',
      cidadeNormalizada: 'sao paulo',
      textoBusca:
        'eletricista residencial instalacao e conserto de tomadas, chuveiros e quadros.',
      precoBaseCentavos: 15000,
      status: 'ativo',
      criadoEm: CONTEXTO.agora,
      versao: 1,
    });
  });

  it('apara espaços nas pontas e não compartilha a data do contexto', () => {
    const servico = criarServico(
      { ...VALIDA, titulo: '  Eletricista  ', cidade: ' Recife ' },
      CONTEXTO,
    );
    expect(servico.titulo).toBe('Eletricista');
    expect(servico.cidade).toBe('Recife');
    expect(servico.criadoEm).not.toBe(CONTEXTO.agora);
  });

  it.each([undefined, null, '', '   '])(
    'D7: cidade %j significa serviço sem cidade',
    (cidade) => {
      const servico = criarServico({ ...VALIDA, cidade }, CONTEXTO);
      expect(servico).not.toHaveProperty('cidade');
      expect(servico).not.toHaveProperty('cidadeNormalizada');
    },
  );

  it('aceita os limites exatos de tamanho', () => {
    expect(() =>
      criarServico(
        {
          ...VALIDA,
          titulo: 'a'.repeat(LIMITES_DO_SERVICO.titulo.min),
          descricao: 'd'.repeat(LIMITES_DO_SERVICO.descricao.max),
          cidade: 'c'.repeat(LIMITES_DO_SERVICO.cidade.max),
        },
        CONTEXTO,
      ),
    ).not.toThrow();
    expect(() =>
      criarServico(
        {
          ...VALIDA,
          titulo: 'a'.repeat(LIMITES_DO_SERVICO.titulo.max),
          descricao: 'd',
          cidade: 'cc',
        },
        CONTEXTO,
      ),
    ).not.toThrow();
  });

  it.each<[string, EntradaDeServico, CampoInvalido]>([
    [
      'título ausente',
      { ...VALIDA, titulo: undefined },
      { campo: 'titulo', motivo: 'obrigatorio' },
    ],
    [
      'título em branco',
      { ...VALIDA, titulo: '   ' },
      { campo: 'titulo', motivo: 'obrigatorio' },
    ],
    [
      'título curto',
      { ...VALIDA, titulo: 'abcd' },
      { campo: 'titulo', motivo: 'tamanho' },
    ],
    [
      'título longo',
      { ...VALIDA, titulo: 'a'.repeat(81) },
      { campo: 'titulo', motivo: 'tamanho' },
    ],
    [
      'título que não é texto',
      { ...VALIDA, titulo: 12345 },
      { campo: 'titulo', motivo: 'invalido' },
    ],
    [
      'descrição ausente',
      { ...VALIDA, descricao: null },
      { campo: 'descricao', motivo: 'obrigatorio' },
    ],
    [
      'descrição longa',
      { ...VALIDA, descricao: 'd'.repeat(2001) },
      { campo: 'descricao', motivo: 'tamanho' },
    ],
    [
      'categoria ausente',
      { ...VALIDA, categoria: undefined },
      { campo: 'categoria', motivo: 'obrigatorio' },
    ],
    [
      'categoria desconhecida',
      { ...VALIDA, categoria: 'jardinagem' },
      { campo: 'categoria', motivo: 'invalido' },
    ],
    [
      'categoria com caixa errada',
      { ...VALIDA, categoria: 'TI' },
      { campo: 'categoria', motivo: 'invalido' },
    ],
    [
      'cidade curta',
      { ...VALIDA, cidade: 'A' },
      { campo: 'cidade', motivo: 'tamanho' },
    ],
    [
      'cidade longa',
      { ...VALIDA, cidade: 'c'.repeat(81) },
      { campo: 'cidade', motivo: 'tamanho' },
    ],
    [
      'cidade que não é texto',
      { ...VALIDA, cidade: 10 },
      { campo: 'cidade', motivo: 'invalido' },
    ],
    [
      'preço ausente',
      { ...VALIDA, precoBaseCentavos: undefined },
      { campo: 'precoBaseCentavos', motivo: 'obrigatorio' },
    ],
    [
      'preço zero',
      { ...VALIDA, precoBaseCentavos: 0 },
      { campo: 'precoBaseCentavos', motivo: 'invalido' },
    ],
    [
      'preço negativo',
      { ...VALIDA, precoBaseCentavos: -1 },
      { campo: 'precoBaseCentavos', motivo: 'invalido' },
    ],
    [
      'preço fracionado',
      { ...VALIDA, precoBaseCentavos: 10.5 },
      { campo: 'precoBaseCentavos', motivo: 'invalido' },
    ],
    [
      'preço em texto',
      { ...VALIDA, precoBaseCentavos: '100' },
      { campo: 'precoBaseCentavos', motivo: 'invalido' },
    ],
    [
      'preço NaN',
      { ...VALIDA, precoBaseCentavos: Number.NaN },
      { campo: 'precoBaseCentavos', motivo: 'invalido' },
    ],
    [
      'título com caractere nulo',
      { ...VALIDA, titulo: 'Pintura\u0000casa' },
      { campo: 'titulo', motivo: 'invalido' },
    ],
    [
      'descrição com caractere nulo',
      { ...VALIDA, descricao: 'x\u0000y' },
      { campo: 'descricao', motivo: 'invalido' },
    ],
    [
      'cidade com caractere nulo',
      { ...VALIDA, cidade: 'La\u0000vras' },
      { campo: 'cidade', motivo: 'invalido' },
    ],
    [
      'preço acima do integer do banco',
      { ...VALIDA, precoBaseCentavos: 2_147_483_648 },
      { campo: 'precoBaseCentavos', motivo: 'invalido' },
    ],
  ])('recusa %s', (_nome, entrada, esperado) => {
    expect(camposDoErro(entrada)).toEqual([esperado]);
  });

  it('junta todos os campos inválidos num único erro', () => {
    expect(
      camposDoErro({
        titulo: 'ab',
        categoria: 'x',
        cidade: 'A',
        precoBaseCentavos: 0,
      }),
    ).toEqual([
      { campo: 'titulo', motivo: 'tamanho' },
      { campo: 'descricao', motivo: 'obrigatorio' },
      { campo: 'categoria', motivo: 'invalido' },
      { campo: 'precoBaseCentavos', motivo: 'invalido' },
      { campo: 'cidade', motivo: 'tamanho' },
    ]);
  });

  it('trata entrada nula como todos os obrigatórios ausentes', () => {
    expect(camposDoErro(null).map((c) => c.campo)).toEqual([
      'titulo',
      'descricao',
      'categoria',
      'precoBaseCentavos',
    ]);
  });

  it('não coloca o valor informado no erro (CA15)', () => {
    const segredo = 'texto-pessoal-que-nao-pode-vazar';
    try {
      criarServico(
        { ...VALIDA, titulo: 'ab', descricao: segredo, cidade: 'x' },
        CONTEXTO,
      );
      throw new Error('esperava ErroDeValidacao');
    } catch (erro) {
      const serializado = JSON.stringify(erro) + String(erro);
      expect(serializado).not.toContain('ab"');
      expect(serializado).not.toContain(segredo);
      expect((erro as Error).message).not.toContain('Eletricista');
    }
  });
});

// Família com ZWJ: homem + ZWJ + mulher + ZWJ + menina.
const FAMILIA = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';

describe('criarServico — CA8, controles, bidi e invisíveis', () => {
  it.each([
    ['título com RLO', { titulo: 'Eletricista \u202egnp.exe' }, 'titulo'],
    [
      'título com quebra de linha',
      { titulo: 'Eletricista\nresidencial' },
      'titulo',
    ],
    ['título com ZWJ entre letras', { titulo: 'Eletri\u200Dcista' }, 'titulo'],
    [
      'cidade com espaço de largura zero',
      { cidade: 'São\u200bPaulo' },
      'cidade',
    ],
    ['descrição com marca RTL', { descricao: 'Tomadas \u200f' }, 'descricao'],
    ['descrição com controle C1', { descricao: 'Tomadas\u0085' }, 'descricao'],
  ] as const)('recusa %s com invalido', (_nome, alteracao, campo) => {
    expect(camposDoErro({ ...VALIDA, ...alteracao })).toEqual([
      { campo, motivo: 'invalido' },
    ]);
  });

  it('a descrição aceita quebras de linha, tab e emoji com ZWJ', () => {
    const descricao = `Tomadas e chuveiros.\r\n\t- Atendo a família ${FAMILIA}`;
    expect(criarServico({ ...VALIDA, descricao }, CONTEXTO).descricao).toBe(
      descricao,
    );
  });

  it('grava em NFC e mede depois de normalizar', () => {
    const servico = criarServico(
      {
        ...VALIDA,
        titulo: 'Eletricista de Sa\u0303o Jose\u0301',
        cidade: 'Sa\u0303o Paulo',
      },
      CONTEXTO,
    );
    expect(servico.titulo).toBe('Eletricista de S\u00e3o Jos\u00e9');
    expect(servico.cidade).toBe('S\u00e3o Paulo');
    const titulo = 'e\u0301'.repeat(LIMITES_DO_SERVICO.titulo.max);
    expect(criarServico({ ...VALIDA, titulo }, CONTEXTO).titulo).toBe(
      '\u00e9'.repeat(LIMITES_DO_SERVICO.titulo.max),
    );
  });
});

describe('editarServico (CA26)', () => {
  const ATUAL = criarServico(VALIDA, CONTEXTO);

  it('CA26 — substitui os campos, recalcula cidade e texto de busca e sobe a versão; id, autor, status e criadoEm ficam', () => {
    const editado = editarServico(
      { ...ATUAL, versao: 4 },
      {
        titulo: '  Encanador de plantão ',
        descricao: 'Vazamentos e DESENTUPIMENTO.',
        categoria: 'limpeza',
        cidade: ' Belo Horizonte ',
        precoBaseCentavos: 9900,
      },
    );

    expect(editado).toEqual({
      id: ATUAL.id,
      autorId: 'autor-1',
      titulo: 'Encanador de plantão',
      descricao: 'Vazamentos e DESENTUPIMENTO.',
      categoria: 'limpeza',
      cidade: 'Belo Horizonte',
      cidadeNormalizada: 'belo horizonte',
      textoBusca: 'encanador de plantao vazamentos e desentupimento.',
      precoBaseCentavos: 9900,
      status: 'ativo',
      criadoEm: CONTEXTO.agora,
      versao: 5,
    });
    expect(Object.isFrozen(editado)).toBe(true);
    expect(editado.criadoEm).not.toBe(ATUAL.criadoEm);
  });

  it.each([undefined, null, '', '  '])(
    'D7 — cidade %j na edição tira a cidade do serviço',
    (cidade) => {
      const editado = editarServico(ATUAL, { ...VALIDA, cidade });
      expect(editado).not.toHaveProperty('cidade');
      expect(editado).not.toHaveProperty('cidadeNormalizada');
    },
  );

  it('CA6 — usa a mesma validação da criação: todos os campos inválidos num único erro, sem o valor', () => {
    const segredo = 'texto-pessoal-da-edicao';
    let capturado: unknown;
    try {
      editarServico(ATUAL, {
        titulo: 'ab',
        descricao: segredo,
        categoria: 'x',
        cidade: 'A',
        precoBaseCentavos: 0,
      });
    } catch (erro) {
      capturado = erro;
    }

    expect(capturado).toBeInstanceOf(ErroDeValidacao);
    expect((capturado as ErroDeValidacao).campos).toEqual([
      { campo: 'titulo', motivo: 'tamanho' },
      { campo: 'categoria', motivo: 'invalido' },
      { campo: 'precoBaseCentavos', motivo: 'invalido' },
      { campo: 'cidade', motivo: 'tamanho' },
    ]);
    expect(JSON.stringify(capturado) + String(capturado)).not.toContain(
      segredo,
    );
  });

  it('entrada nula aponta todos os obrigatórios e não mexe no serviço atual', () => {
    expect(() => editarServico(ATUAL, null)).toThrow(ErroDeValidacao);
    expect(ATUAL.titulo).toBe('Eletricista residencial');
    expect(ATUAL.versao).toBe(1);
  });
});
