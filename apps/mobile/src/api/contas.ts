/**
 * Contas e sessões. Como em todo `src/api/*`, cada função recebe o
 * `ClienteHttp` como primeiro parâmetro (o contêiner ou o hook de consulta
 * pega o cliente da sessão).
 */
import type { ClienteHttp } from './cliente';
import { ErroDaApi } from './erros';
import type {
  ConfirmacaoDeIdentidade,
  Credenciais,
  DadosExportados,
  EntradaComGoogle,
  Sessao,
} from './tipos';

/** `POST /contas`, sem token. 409 `email_em_uso` sai como `ErroDaApi`. */
export async function cadastrar(
  cliente: ClienteHttp,
  { email, senha }: Credenciais,
): Promise<Sessao> {
  return cliente.post<Sessao>(
    '/contas',
    { email, senha },
    { autenticar: false },
  );
}

/** `POST /sessoes`, sem token. Senha errada: `credenciais_invalidas`. */
export async function entrar(
  cliente: ClienteHttp,
  { email, senha }: Credenciais,
): Promise<Sessao> {
  return cliente.post<Sessao>(
    '/sessoes',
    { email, senha },
    { autenticar: false },
  );
}

/**
 * `POST /sessoes/google`, sem token (ADR-012). O corpo leva só o `idToken`
 * e, no reenvio que cria a conta, `aceiteDosTermos: true` (CA100): nada de
 * e-mail ou `sub` vindo do app (a API recusa com 400). 200 ou 201 devolvem a
 * sessão. Os erros saem como `ErroDaApi`, sem o token: 401
 * `token_google_invalido` (rota de entrada: não expira sessão nenhuma), 403
 * `email_nao_verificado`, 409 `aceite_obrigatorio` ou `email_em_uso`, 429 e
 * 503 `google_indisponivel` ou `google_nao_configurado`.
 */
export async function entrarComGoogle(
  cliente: ClienteHttp,
  { idToken, aceiteDosTermos }: EntradaComGoogle,
): Promise<Sessao> {
  const corpo: EntradaComGoogle =
    aceiteDosTermos === true ? { idToken, aceiteDosTermos: true } : { idToken };
  return cliente.post<Sessao>('/sessoes/google', corpo, { autenticar: false });
}

/**
 * Corpo de exclusão e exportação com só o meio escolhido, mesmo que quem
 * chama passe um objeto com mais campos (a API aceita uma chave só).
 */
function corpoDaConfirmacao(
  confirmacao: ConfirmacaoDeIdentidade,
): ConfirmacaoDeIdentidade {
  return 'idTokenGoogle' in confirmacao
    ? { idTokenGoogle: confirmacao.idTokenGoogle }
    : { senha: confirmacao.senha };
}

/**
 * `DELETE /sessoes`: revoga só a sessão do `token` dado, e não a que a porta
 * guarda agora. O `sair` captura o token, limpa o local e só então chama
 * esta função, em segundo plano (S6). Um 401 aqui não chama `aoExpirar`
 * (rota de entrada).
 */
export async function sair(cliente: ClienteHttp, token: string): Promise<void> {
  await cliente.delete<void>('/sessoes', { token });
}

/**
 * `POST /contas/eu/exclusao` (CA17), com token. O corpo leva só `{senha}` ou
 * só `{idTokenGoogle}` (CA103). 204 apaga a conta e derruba todas as
 * sessões. 403 `senha_incorreta` ou `google_nao_confere`, 429
 * `muitas_requisicoes`, 503 `google_*` e 401 (sessão expirada, que chama
 * `aoExpirar`) saem como `ErroDaApi`, sem a senha nem o token (CA24, CA104).
 */
export async function excluirConta(
  cliente: ClienteHttp,
  confirmacao: ConfirmacaoDeIdentidade,
): Promise<void> {
  await cliente.post<void>(
    '/contas/eu/exclusao',
    corpoDaConfirmacao(confirmacao),
  );
}

/**
 * `POST /contas/eu/exportacao` (CA19), com token. O corpo e os erros são os
 * da exclusão. Resposta que não seja um objeto com `formato` em texto
 * (vazia, 204, lista) vira `ErroDaApi(200, 'interno')`, sem nada do corpo
 * (CA24).
 */
export async function exportarDados(
  cliente: ClienteHttp,
  confirmacao: ConfirmacaoDeIdentidade,
): Promise<DadosExportados> {
  const corpo = corpoDaConfirmacao(confirmacao);
  const dados = await cliente.post<unknown>('/contas/eu/exportacao', corpo);
  if (!ehDadosExportados(dados)) {
    throw new ErroDaApi(200, 'interno');
  }
  return dados;
}

function ehDadosExportados(dados: unknown): dados is DadosExportados {
  return (
    typeof dados === 'object' &&
    dados !== null &&
    !Array.isArray(dados) &&
    typeof (dados as { formato?: unknown }).formato === 'string'
  );
}
