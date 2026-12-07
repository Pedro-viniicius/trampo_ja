import { ehErroDaApi, ehErroDeRede } from '../api/erros';
import type { CampoInvalido, MotivoDeCampo } from '../api/tipos';
import { type ChaveDeErro, textos } from '../textos/pt-BR';

export type { ChaveDeErro };

/** Formulário (ou ação) que originou o erro; define quais campos valem. */
export type Formulario =
  | 'entrar'
  | 'cadastro'
  | 'perfil'
  | 'trampo'
  | 'servico'
  | 'candidatura'
  /** Entrar ou criar conta com Google (`POST /sessoes/google`, ADR-012). */
  | 'google'
  | 'nenhum';

/**
 * Texto de uma ação sem formulário que falhou por falta de conexão ou por
 * excesso de tentativas; qualquer outro erro vira `padrao`. O erro cru nunca
 * vai para a tela.
 */
export function textoDeErroDeAcao(erro: unknown, padrao: string): string {
  const { geral } = chaveDoErro(erro, 'nenhum');
  return geral === 'sem_conexao' || geral === 'muitas_tentativas_acao'
    ? textos.erros[geral]
    : padrao;
}

export interface ErroTraduzido {
  /** Erro que não é de um campo (mostrado acima do botão ou como aviso). */
  readonly geral?: ChaveDeErro;
  /** Erro por campo do formulário (`email`, `nome`, `habilidades`...). */
  readonly campos: Partial<Record<string, ChaveDeErro>>;
}

const CAMPOS_DO_FORMULARIO: Record<Formulario, readonly string[]> = {
  entrar: ['email', 'senha'],
  cadastro: ['email', 'senha'],
  perfil: ['nome', 'cidade', 'descricao', 'habilidades'],
  trampo: [
    'titulo',
    'descricao',
    'categoria',
    'cidade',
    'valorCentavos',
    'prazo',
  ],
  servico: ['titulo', 'descricao', 'categoria', 'cidade', 'precoBaseCentavos'],
  candidatura: ['mensagem', 'valorPropostoCentavos'],
  // O corpo é só o ID token: nenhum campo é da pessoa.
  google: [],
  nenhum: [],
};

/**
 * Textos livres em que a API responde `invalido` por caractere não permitido
 * (controle, direção do texto, invisível; vistoria de segurança, CA8). As
 * habilidades ficam de fora: lá `invalido` também é a repetida, e o texto
 * `habilidade_invalida` cobre os dois casos.
 */
const TEXTOS_LIVRES: ReadonlySet<string> = new Set([
  'nome',
  'cidade',
  'descricao',
  'titulo',
  'mensagem',
]);

function chaveDoCampo(
  campo: string,
  motivo: MotivoDeCampo,
  formulario: Formulario,
): ChaveDeErro | undefined {
  if (motivo === 'invalido' && TEXTOS_LIVRES.has(campo)) {
    return 'texto_caractere_invalido';
  }
  switch (campo) {
    case 'email':
      return 'email_invalido';
    case 'senha':
      // No cadastro, `invalido` é a senha comum (lista da API, CA7).
      return formulario === 'cadastro' && motivo === 'invalido'
        ? 'senha_comum'
        : 'senha_curta';
    case 'nome':
      return motivo === 'obrigatorio' ? 'nome_obrigatorio' : 'nome_tamanho';
    case 'cidade':
      if (motivo !== 'obrigatorio') {
        return 'cidade_tamanho';
      }
      return formulario === 'perfil'
        ? 'cidade_obrigatoria'
        : 'cidade_anuncio_obrigatoria';
    case 'descricao':
      if (formulario === 'perfil') {
        return 'descricao_tamanho';
      }
      if (motivo !== 'obrigatorio') {
        return 'descricao_anuncio_tamanho';
      }
      return formulario === 'servico'
        ? 'descricao_servico_obrigatoria'
        : 'descricao_trampo_obrigatoria';
    case 'titulo':
      return 'titulo_tamanho';
    case 'categoria':
      return 'categoria_obrigatoria';
    case 'valorCentavos':
    case 'precoBaseCentavos':
      return 'valor_invalido';
    case 'valorPropostoCentavos':
      return 'valor_proposto_invalido';
    case 'prazo':
      return 'prazo_invalido';
    case 'mensagem':
      return motivo === 'obrigatorio'
        ? 'mensagem_obrigatoria'
        : 'mensagem_tamanho';
    case 'habilidades':
      if (motivo === 'obrigatorio') {
        return 'habilidade_obrigatoria';
      }
      return motivo === 'tamanho'
        ? 'habilidades_demais'
        : 'habilidade_invalida';
    default:
      return undefined;
  }
}

function chaveDeItemDeHabilidade(motivo: MotivoDeCampo): ChaveDeErro {
  return motivo === 'tamanho' ? 'habilidade_tamanho' : 'habilidade_invalida';
}

// `habilidades.3` -> `habilidades` (o índice não importa para o texto).
const ITEM_DE_HABILIDADE = /^habilidades\.\d+$/;

function camposDoErro400(
  campos: readonly CampoInvalido[],
  formulario: Formulario,
): Partial<Record<string, ChaveDeErro>> {
  const aceitos = CAMPOS_DO_FORMULARIO[formulario];
  const resultado: Partial<Record<string, ChaveDeErro>> = {};
  let itemDeHabilidade: ChaveDeErro | undefined;

  for (const { campo, motivo } of campos) {
    if (ITEM_DE_HABILIDADE.test(campo)) {
      // O primeiro item recusado decide o texto do grupo.
      if (aceitos.includes('habilidades') && itemDeHabilidade === undefined) {
        itemDeHabilidade = chaveDeItemDeHabilidade(motivo);
      }
      continue;
    }
    if (!aceitos.includes(campo)) {
      continue;
    }
    const chave = chaveDoCampo(campo, motivo, formulario);
    if (chave !== undefined && resultado[campo] === undefined) {
      resultado[campo] = chave;
    }
  }

  // Erro da lista inteira (vazia, grande demais) vale mais que o de item.
  if (itemDeHabilidade !== undefined && resultado.habilidades === undefined) {
    resultado.habilidades = itemDeHabilidade;
  }
  return resultado;
}

// Código do 409 -> chave. Vale para qualquer formulário: a API é quem decide.
const CONFLITOS: ReadonlyMap<string, ChaveDeErro> = new Map<
  string,
  ChaveDeErro
>([
  ['email_em_uso', 'email_em_uso'],
  ['perfil_incompleto', 'perfil_incompleto'],
  ['autor_nao_pode_candidatar', 'autor_nao_pode_candidatar'],
  ['candidatura_duplicada', 'candidatura_duplicada'],
  ['trampo_nao_aberto', 'trampo_nao_aberto'],
  ['candidatura_nao_pendente', 'candidatura_nao_pendente'],
  ['conflito_de_versao', 'conflito_de_versao'],
  ['trampo_nao_editavel', 'trampo_nao_editavel'],
  ['conversa_consigo_mesmo', 'conversa_consigo_mesmo'],
  // V2b: avaliações e equipe favorita.
  ['avaliacao_ja_feita', 'avaliacao_ja_feita'],
  ['trampo_nao_encerrado', 'trampo_nao_encerrado'],
  ['favorito_invalido', 'favorito_invalido'],
  ['limite_de_favoritos', 'limite_de_favoritos'],
  // Exportação acima do limite (CA48, D41): o texto orienta pedir por e-mail.
  ['exportacao_grande', 'exportacao_grande'],
]);

/**
 * 409 que muda de texto no login com Google: o e-mail já tem conta (com
 * senha), e não há vínculo automático (D78, CA102).
 */
const CONFLITOS_DO_GOOGLE: ReadonlyMap<string, ChaveDeErro> = new Map<
  string,
  ChaveDeErro
>([['email_em_uso', 'email_com_senha']]);

/** 503 com código conhecido -> chave. Outro 503 -> `erro_servidor`. */
const INDISPONIVEIS: ReadonlyMap<string, ChaveDeErro> = new Map<
  string,
  ChaveDeErro
>([
  ['google_indisponivel', 'google_indisponivel'],
  ['google_nao_configurado', 'google_nao_configurado'],
]);

const SERVIDOR: ErroTraduzido = { geral: 'erro_servidor', campos: {} };

/**
 * Formulários de acesso, em que o 429 é o limite de tentativas de entrada
 * (`muitas_tentativas`; no Google, o limite por IP, CA107). Nos demais, é o
 * limite de ações por conta (D29).
 */
const FORMULARIOS_DE_ACESSO: ReadonlySet<Formulario> = new Set<Formulario>([
  'entrar',
  'cadastro',
  'google',
]);

/** 403 com código conhecido -> chave. Outro 403 -> `erro_servidor`. */
const PROIBIDOS: ReadonlyMap<string, ChaveDeErro> = new Map<
  string,
  ChaveDeErro
>([
  ['sem_vinculo', 'sem_vinculo'],
  ['senha_incorreta', 'senha_incorreta'],
  // Login com Google: e-mail da conta Google não verificado (CA101) e
  // confirmação de exclusão ou exportação com outra conta (CA103).
  ['email_nao_verificado', 'email_nao_verificado'],
  ['google_nao_confere', 'google_nao_confere'],
]);

/**
 * Traduz um erro da API ou de rede em chaves de `textos.erros` (o contêiner
 * troca a chave pelo texto). Devolve só chaves: nunca `erro.message`, o
 * corpo, a URL nem o que a pessoa digitou (CA15).
 *
 * - `ErroDeRede` -> `sem_conexao`.
 * - 401 `credenciais_invalidas` -> `credenciais_invalidas`; 401
 *   `token_google_invalido` -> `token_google_invalido`; outro 401 ->
 *   `sessao_expirada`.
 * - 409 com código conhecido (`email_em_uso`, `perfil_incompleto`,
 *   `autor_nao_pode_candidatar`, `candidatura_duplicada`, `trampo_nao_aberto`,
 *   `candidatura_nao_pendente`, `conflito_de_versao`,
 *   `trampo_nao_editavel`, `conversa_consigo_mesmo`, `exportacao_grande`,
 *   `avaliacao_ja_feita`, `trampo_nao_encerrado`, `favorito_invalido`,
 *   `limite_de_favoritos`)
 *   -> a chave de mesmo nome em `geral`; outro 409 -> `erro_servidor`. No
 *   formulário `google`, 409 `email_em_uso` -> `email_com_senha` (D78).
 * - 403 `sem_vinculo` (abrir conversa sem candidatura nem contratação) ->
 *   `sem_vinculo`; 403 `senha_incorreta` (excluir a conta, exportar os
 *   dados) -> `senha_incorreta`; 403 `email_nao_verificado` e
 *   `google_nao_confere` -> a chave de mesmo nome; outro 403 ->
 *   `erro_servidor`.
 * - 429 -> `muitas_tentativas` em `entrar`, `cadastro` e `google` (limite de
 *   tentativas de entrada); em qualquer outro formulário, inclusive `nenhum`
 *   (busca, conversa, exclusão, exportação), `muitas_tentativas_acao`
 *   (limite de ações por conta, CA20).
 * - 503 `google_indisponivel` e `google_nao_configurado` -> a chave de
 *   mesmo nome; outro 503 -> `erro_servidor`.
 * - 404 -> `nao_encontrado`.
 * - 400 com campos conhecidos do `formulario` -> uma chave por campo;
 *   `habilidades.N` agrupa em `habilidades`.
 * - O resto (400 sem campo conhecido, 5xx, erro desconhecido) ->
 *   `erro_servidor`.
 */
export function chaveDoErro(
  erro: unknown,
  formulario: Formulario,
): ErroTraduzido {
  if (ehErroDeRede(erro)) {
    return { geral: 'sem_conexao', campos: {} };
  }
  if (!ehErroDaApi(erro)) {
    return SERVIDOR;
  }

  switch (erro.status) {
    case 400: {
      const campos = camposDoErro400(erro.campos, formulario);
      return Object.keys(campos).length > 0 ? { campos } : SERVIDOR;
    }
    case 401:
      if (erro.codigo === 'credenciais_invalidas') {
        return { geral: 'credenciais_invalidas', campos: {} };
      }
      return {
        geral:
          erro.codigo === 'token_google_invalido'
            ? 'token_google_invalido'
            : 'sessao_expirada',
        campos: {},
      };
    case 403: {
      const geral = PROIBIDOS.get(erro.codigo);
      return geral === undefined ? SERVIDOR : { geral, campos: {} };
    }
    case 404:
      return { geral: 'nao_encontrado', campos: {} };
    case 409: {
      const geral =
        (formulario === 'google'
          ? CONFLITOS_DO_GOOGLE.get(erro.codigo)
          : undefined) ?? CONFLITOS.get(erro.codigo);
      return geral === undefined ? SERVIDOR : { geral, campos: {} };
    }
    case 429:
      return {
        geral: FORMULARIOS_DE_ACESSO.has(formulario)
          ? 'muitas_tentativas'
          : 'muitas_tentativas_acao',
        campos: {},
      };
    case 503: {
      const geral = INDISPONIVEIS.get(erro.codigo);
      return geral === undefined ? SERVIDOR : { geral, campos: {} };
    }
    default:
      return SERVIDOR;
  }
}

/**
 * Texto (pt-BR) de um erro que não é de formulário: o `geral` de
 * `chaveDoErro`, ou "erro do servidor". Nunca `erro.message`.
 */
export function mensagemDoErro(erro: unknown): string {
  return textos.erros[chaveDoErro(erro, 'nenhum').geral ?? 'erro_servidor'];
}
