import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify';
// Importado pelo efeito: traz a declaração de `FastifyRequest.contaId`.
import './autenticacao.js';
import {
  tratarErro,
  tratarErroDoRoteador,
  tratarRotaInexistente,
} from './erros.js';
import type { OpcoesDoLoggerFastify } from './logger.js';

export interface OpcoesDoServidor {
  /**
   * Opções criadas por `criarLogger` (com `redact` e serializers seguros) ou
   * `false` para não registrar nada. O atalho `true` do Fastify não é aceito,
   * porque usaria o logger sem as proteções do CA15.
   */
  readonly logger: OpcoesDoLoggerFastify | false;
  /**
   * `trustProxy` do Fastify, que decide de onde vem `request.ip` (e, com ele,
   * a chave do rate limit). Padrão `false`: o IP da conexão. Atrás de proxy,
   * passe os IPs/CIDRs do proxy (texto separado por vírgula); `true` confia em
   * qualquer `X-Forwarded-For` e só é seguro se só o proxy alcança a porta.
   * Número de saltos não é aceito: o Fastify 5 não confia em ninguém com ele.
   */
  readonly trustProxy?: string | boolean;
}

/**
 * Opções do Ajv que validam os schemas das rotas, por cima do padrão do
 * `@fastify/ajv-compiler` (que segue valendo no resto, inclusive
 * `allErrors: false`, que evita DoS na validação):
 * - `coerceTypes: false`: `type: 'string'` aceita só texto. O padrão (`'array'`)
 *   converteria número, booleano e `null` em texto e um valor solto em lista.
 *   Querystring e parâmetros de rota chegam sempre como texto: quem precisa de
 *   número converte na rota (ex.: `limite` da busca).
 * - `removeAdditional: true` (o padrão do Fastify): com
 *   `additionalProperties: false` sozinho, a chave fora do schema seria
 *   apagada em silêncio antes do handler. Por isso todo schema de corpo
 *   também declara `propertyNames: { enum: [...] }`, que recusa a chave extra
 *   com 400 `dados_invalidos` (ex.: `autorId` ou `status` no corpo de
 *   `POST /trampos`).
 */
export const OPCOES_DO_AJV = {
  coerceTypes: false,
  removeAdditional: true,
  allErrors: false,
} as const;

/**
 * Tempos e limites do servidor HTTP (S-A1, S-B2). O Fastify 5 põe
 * `requestTimeout: 0` e anula os 300 s do Node: sem estes números, um cliente
 * que manda o corpo a conta-gotas (slowloris) segura a conexão para sempre.
 * - `requestTimeoutMs`: a requisição inteira (cabeçalhos e corpo) chega em
 *   até 30 s, ou o Node responde 408 e fecha;
 * - `headersTimeoutMs`: os cabeçalhos chegam em até 15 s (precisa ser ≤
 *   `requestTimeoutMs`);
 * - `connectionTimeoutMs`: socket sem atividade por 60 s é fechado;
 * - `keepAliveTimeoutMs`: conexão ociosa entre requisições fica 72 s (o padrão
 *   do Fastify, acima dos 60 s de ociosidade comuns em balanceadores);
 * - `maxConnections`: teto de sockets abertos no processo; acima dele o Node
 *   recusa a conexão nova;
 * - `bodyLimitBytes`: 64 KiB. O maior corpo legítimo (2000 pontos de código
 *   escapados como `\uXXXX`) dá cerca de 24 KB, e o ID token do Google tem até
 *   4096 bytes. Corpo maior: 413 `corpo_grande_demais`.
 *
 * O HSTS fica no terminador TLS (proxy na frente da API), não aqui: a API
 * escuta HTTP puro.
 */
export const LIMITES_DO_SERVIDOR = {
  requestTimeoutMs: 30_000,
  headersTimeoutMs: 15_000,
  connectionTimeoutMs: 60_000,
  keepAliveTimeoutMs: 72_000,
  maxConnections: 4096,
  bodyLimitBytes: 64 * 1024,
} as const;

/**
 * Cabeçalhos de toda resposta da API (S-A3, OWASP REST Security), inclusive
 * 404, 413, 429, erros do tratador e URL malformada. A API só fala JSON com o
 * app: nada fica em cache, nada é interpretado como outro tipo, nada é
 * embutido em página nem lido por outra origem. `Server` e `X-Powered-By` o
 * Fastify já não manda.
 */
export const CABECALHOS_DE_SEGURANCA = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
} as const;

function aplicarCabecalhosDeSeguranca(resposta: FastifyReply): void {
  resposta.headers(CABECALHOS_DE_SEGURANCA);
}

/**
 * Fábrica da instância Fastify: limites, cabeçalhos de segurança, tratador de
 * erros, 404 e `contaId` registrados, sem rotas. Cada módulo registra as suas
 * como plugin; o `listen` fica no entrypoint `src/servidor.ts`.
 */
export function criarServidor(opcoes: OpcoesDoServidor): FastifyInstance {
  const servidor = Fastify({
    logger: opcoes.logger,
    ajv: { customOptions: OPCOES_DO_AJV },
    trustProxy: opcoes.trustProxy ?? false,
    requestTimeout: LIMITES_DO_SERVIDOR.requestTimeoutMs,
    connectionTimeout: LIMITES_DO_SERVIDOR.connectionTimeoutMs,
    keepAliveTimeout: LIMITES_DO_SERVIDOR.keepAliveTimeoutMs,
    bodyLimit: LIMITES_DO_SERVIDOR.bodyLimitBytes,
    // URL malformada (ex.: `%E0%A4%A`) não chega ao roteador nem aos hooks:
    // sem isto, o Fastify responde com o código `FST_ERR_*` e ecoa o caminho.
    frameworkErrors: (erro, _requisicao, resposta) => {
      aplicarCabecalhosDeSeguranca(resposta);
      tratarErroDoRoteador(erro, resposta);
    },
  });
  // O Fastify não tem opção para estes dois: valem no `http.Server`, que o
  // Node consulta a cada conferência das conexões.
  servidor.server.headersTimeout = LIMITES_DO_SERVIDOR.headersTimeoutMs;
  servidor.server.maxConnections = LIMITES_DO_SERVIDOR.maxConnections;
  // `onRequest` na raiz, antes de qualquer rota e plugin: roda primeiro em
  // toda requisição roteada (inclusive o 404) e os cabeçalhos ficam na
  // resposta mesmo quando um hook seguinte ou o handler lança, porque o
  // tratador de erros só troca `content-type` e `content-length`.
  servidor.addHook(
    'onRequest',
    function cabecalhosDeSeguranca(_requisicao, resposta, pronto) {
      aplicarCabecalhosDeSeguranca(resposta);
      pronto();
    },
  );
  // Valor inicial nas rotas públicas; `exigirAutenticacao` sobrescreve.
  servidor.decorateRequest('contaId', '');
  servidor.setErrorHandler(tratarErro);
  servidor.setNotFoundHandler(tratarRotaInexistente);
  return servidor;
}
