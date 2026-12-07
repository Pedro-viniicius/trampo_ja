# Plano técnico: entrar com conta Google
- Brief: não há (pedido do dono pelo lead; login social estava fora do escopo em `docs/produto/briefs/mvp-trampo-ja.md:58`)
- Data: 2026-11-19
- Spec de tela (em paralelo): `docs/produto/specs/login-google.md`

## Objetivo e critérios de aceite

Permitir criar conta e entrar no app com a conta Google, sem mudar o tipo de sessão da API. O pedido também cobre exclusão e exportação para quem não tem senha e as regras de LGPD. Quem usa e-mail e senha não percebe mudança.

- CA99 — Em Entrada, Entrar e Cadastro, com o Google disponível (CA106), a pessoa toca em "Continuar com Google" e escolhe a conta. Ela entra com o mesmo `{token}` opaco de `POST /sessoes`. A impressão da conta (D43) vem do e-mail que o SDK devolve, e o retorno da sessão expirada (CA50) vale para a mesma conta. Se a pessoa cancelar a escolha, nada acontece.
- CA100 — Na primeira entrada (`sub` sem conta), a API responde 409 `aceite_obrigatorio` sem criar nada. O app mostra a confirmação de criação com o texto do aceite (D27, sem caixa de seleção; idade mínima pelos termos, D28) e reenvia o mesmo ID token com `aceiteDosTermos: true`, recebendo 201 `{token}`. Cancelar não cria conta. Nas entradas seguintes, a API responde 200 com a mesma conta, achada pelo `sub`.
- CA101 — A API só aceita o ID token que ela mesma verifica com `jose`. A verificação cobre a assinatura RS256 pelas chaves públicas do Google (JWKS), `iss` ∈ {`https://accounts.google.com`, `accounts.google.com`}, `aud` ∈ `GOOGLE_CLIENT_IDS`, `exp` e `iat` (tolerância de 30 s) e `sub` e `email` presentes. Qualquer falha responde 401 `token_google_invalido`; `email_verified` diferente de `true`, 403 `email_nao_verificado`. O corpo é fechado: `email`, `sub` ou outra chave vinda do app responde 400.
- CA102 — Não há vínculo automático. Se o e-mail do Google já é de uma conta (com senha ou com outro `sub`), a API responde 409 `email_em_uso` e não muda a conta. O app diz para entrar com e-mail e senha. `POST /sessoes` numa conta só-Google responde 401 `credenciais_invalidas`, com o mesmo tempo de uma senha errada (hash fictício).
- CA103 — `POST /contas/eu/exclusao` e `/exportacao` aceitam `{senha}` ou `{idTokenGoogle}`, um dos dois. O token Google passa pelo CA101, precisa do `sub` vinculado à conta e ter `iat` de até 10 min. Fora disso, 403 `google_nao_confere`, e nunca 401, que derrubaria a sessão no app. No app, a sessão aberta com Google confirma com "Confirmar com Google" no lugar da senha. As contas com senha seguem a D25 e a D26 como hoje.
- CA104 — LGPD. O `sub` é dado pessoal.
  - A exclusão apaga a linha de `identidades_externas` na mesma transação (D25), e a lápide refaz a exclusão (ADR-007).
  - A exportação v1 ganha `identidadesExternas: [{provedor, sub, vinculadaEm}]`, com lista vazia para quem só tem senha (precedente da D58).
  - `idToken`, `idTokenGoogle` e `sub` entram no redact do logger, e nenhum erro carrega payload do token.
  - O app nunca guarda o ID token: nada de secure-store, parâmetro de rota, `testID`, log ou cache de mutação depois de usado.
- CA105 — Nenhum teste chama serviço externo.
  - O verificador é uma porta com fake em `adaptadores/memoria/`. O adaptador `jose` é testado com chaves RSA geradas no teste (`createLocalJWKSet`).
  - No app, o login Google é uma porta com fake injetado, e a API é o `fetch-falso`. O pacote nativo é mockado no `setup-jest` para lançar se alguém o usar.
- CA106 — Sem configuração, nada quebra.
  - API sem `GOOGLE_CLIENT_IDS`: sobe normal, `POST /sessoes/google` e `{idTokenGoogle}` respondem 503 `google_nao_configurado`, e o resto não muda.
  - App sem `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (no iOS, também sem `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`), no Expo Go ou sem o módulo nativo: o botão não aparece. Na sessão Google, Excluir e Exportar mostram que a confirmação está indisponível.
- CA107 — `POST /sessoes/google` é rota pública, com o limite por IP de 10/min (D2) e contador próprio. Ela não passa pelo limite por e-mail+IP nem pelo teto por conta da D31, que protegem a senha. A reautenticação conta no grupo de exclusão e exportação (5 a cada 15 min, D29). Falha ao buscar as chaves do Google responde 503 `google_indisponivel` com `retry-after: 10`.
- CA108 — Duas primeiras entradas simultâneas com o mesmo `sub` criam uma conta só. A segunda recebe 200 com a sessão da mesma conta, pela unicidade no banco e sem um "ler e depois gravar".
- CA109 — O app não mantém a sessão do Google: ele chama `signOut()` do SDK logo depois de obter o token, sem esperar. Assim a escolha de conta aparece sempre, e "Sair" do app não deixa o Google logado.
- CA110 — O fluxo do dono no Expo Go continua: tudo menos o botão Google funciona. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `test:integracao`, `pnpm --filter api build` e `pnpm --filter mobile build` ficam limpos. As versões continuam exatas (`fronteiras-qa.test.ts:124`), e a árvore sem telemetria (CA52) passa.

## Contexto atual

- Conta: `email` único e `senha_hash` NOT NULL (`apps/api/migracoes/0001_contas.ts:18-20`). A entidade exige o hash (`contas/dominio/conta.ts:28-30`).
- Casos de uso:
  - `criarConta` grava conta e sessão numa transação (`aplicacao/casos-de-uso.ts:382-423`, S7).
  - `entrar` já cai no hash fictício quando não há conta (`:476`), então `senhaHash` nulo encaixa sem mexer no tempo.
  - A reautenticação por senha fica em `contaComSenhaConferida` (`:506-522`), usada por `excluirConta` (`:524`) e `exportarDados` (`:581`).
- Rotas: corpos fechados com `propertyNames` (`adaptadores/http/rotas.ts:23-53`). A resposta de sessão é só `{token}` (`:35-40`). O 401 de credenciais é respondido na rota (`:243-253`). O schema da exportação é fechado (`:78-160`).
- Porta `DadosDaConta` e formato v1: `dominio/portas.ts:154-290`. A exclusão de `contas` apaga sessões, conta e grava a lápide (`adaptadores/postgres/repositorios-postgres.ts:365-389`). `tentativas_de_entrada` sai por cascade (`0008`).
- Composição:
  - `ROTAS_PUBLICAS` lista só `POST /contas` e `POST /sessoes` (`composicao.ts:134-137`).
  - O limite por e-mail+IP se aplica só a `/sessoes` (`ehEntrada`, `:114`). O limite por conta não vale em rota pública.
- Config: lê só `DATABASE_URL`, `PORT` e `TRUST_PROXY` (`config.ts:277-284`).
  - O redact cobre `token`, mas não `idToken` nem `sub` (`compartilhado/http/logger.ts:30-44`).
  - `arquitetura.test.ts:19` proíbe `fastify`, `kysely` e `pg` no núcleo.
- API: dependências de produção só `@fastify/rate-limit`, `fastify`, `kysely` e `pg` (`apps/api/package.json`).
- App, rotas e telas: `(publico)/{entrada,entrar,cadastro}.tsx` são contêineres. As telas recebem props (`src/telas/tipos.ts:110-140`). Excluir e Exportar pedem a senha (`tipos.ts:793-819`, `app/(app)/perfil/excluir.tsx`).
- App, sessão:
  - O token e a impressão ficam no secure-store, gravados juntos ou nada (`estado/armazenamento-token.ts:174-197`).
  - `sessao.entrar(token, email?)` está em `estado/sessao.tsx:354`.
  - As mutações de sessão usam `gcTime: 0` e `reset()` (`estado/consultas/conta.ts:52-69`).
- App, configuração e testes:
  - `app.json` não tem `android.package` nem `ios.bundleIdentifier`, e o `scheme` é `trampoja`.
  - `app.config.ts` só confere a URL de produção.
  - Testes barram `firebase` e telemetria nas dependências diretas e transitivas (`src/testes/sem-dado-pessoal.test.tsx:2726`, `dependencias-de-producao.test.ts:38`).
- Pesquisa de 2026-11-19 (npm e docs):
  - Biblioteca nativa: `@react-native-google-signin/google-signin` 17.0.0 (2026-10-29, peer `expo >=52`). No Android, a versão gratuita usa o SDK legado de Google Sign-In, que o Google marcou como obsoleto, sem data de remoção. O Credential Manager só vem na versão paga.
  - Alternativa nativa: `react-native-nitro-google-signin` 2.3.1, gratuita e com Credential Manager, mas exige `react-native-nitro-modules` e existe desde 2026-06.
  - O provedor Google do `expo-auth-session` (58.0.19) está marcado como obsoleto na doc do Expo, que indica a biblioteca nativa. O guia de autenticação Google do Expo (2026-11-02) diz que essas bibliotecas não rodam no Expo Go.
  - API: `jose` 6.2.18 (sem dependências) e `google-auth-library` 11.3.4 (com `gaxios`, `gcp-metadata`, `jws` e outras).
  - `expo-dev-client` do SDK 58: `~58.0.20`.
- Apple, regra 4.8 da App Store: o app que oferece login Google para a conta principal precisa oferecer também um login equivalente que esconda o e-mail (na prática, Sign in with Apple).

## Abordagens consideradas

App:
| Abordagem | Prós | Contras | Risco |
|---|---|---|---|
| A. `@react-native-google-signin/google-signin` (API "Original") + `expo-dev-client` | Padrão de fato, indicado pela doc do `expo-auth-session`. Plugin de config. Sem dependência npm transitiva. | Não roda no Expo Go. No Android, usa o SDK legado (obsoleto). | Médio: troca futura de biblioteca, contida pela porta `LoginGoogle` |
| B. `react-native-nitro-google-signin` + `react-native-nitro-modules` | Credential Manager grátis | Duas dependências nativas, biblioteca nova. Também não roda no Expo Go. | Médio |
| C. `expo-auth-session` (provedor Google) | Roda no navegador do sistema | Obsoleto. O Google não aceita o redirect `exp://` nem esquema próprio em cliente Android. Também não funciona no Expo Go. | Alto |
| D. OAuth web pela API (`expo-web-browser` + redirect https na API) | Roda no Expo Go | Segredo de cliente, troca de código, deep link sujeito a interceptação. No celular, exige a API em https pública (o IP local não serve). | Alto; excesso de engenharia |

API:
| Abordagem | Prós | Contras | Risco |
|---|---|---|---|
| `jose` (`createRemoteJWKSet` + `jwtVerify`) | Sem dependências. Cache, cooldown e timeout prontos. `currentDate` injetável (relógio). Testável com chave local. | Mapear os erros na mão | Baixo |
| `google-auth-library` | API pronta (`verifyIdToken`) | Árvore grande, com metadata do GCP. Difícil de testar sem rede. | Médio |
| `node:crypto` na mão | Zero dependência | Verificar JWT na mão é fonte clássica de bug de segurança | Alto |

Vínculo com conta que já existe (CA102):
| Política | Risco |
|---|---|
| Vincular se `email_verified` | Pré-sequestro de conta. O cadastro atual não confirma o e-mail: um atacante cria conta com o e-mail da vítima e uma senha. Quando a vítima entra com Google, cai na conta do atacante, que continua com a senha e vê tudo o que ela gravar. |
| Vincular e anular a senha e as sessões | Fecha o pré-sequestro, mas quem tinha senha a perde sem aviso, e não há recuperação de senha (D57) |
| **Sem vínculo automático; 409 `email_em_uso`** | Não piora nada: o e-mail ocupado já bloqueia o cadastro hoje. O vínculo dentro da conta logada (com senha) fica para depois. |

## Decisão

App na opção A, com `expo-dev-client` e a porta `LoginGoogle` isolando a biblioteca: a troca para a B, se o SDK legado sair, mexe num só arquivo. API com `jose`. Modelo com a tabela `identidades_externas`, que prepara o Sign in with Apple, que a regra 4.8 vai exigir no iOS. Sem vínculo automático. A reautenticação usa o método com que a sessão foi aberta, guardado no secure-store; não há endpoint novo para descobrir o método. Como não há vínculo, cada conta tem um único método, e o da sessão é sempre válido. Ver ADR-012.

Impacto no teste do dono: no Expo Go do iPhone, tudo continua igual e o botão Google não aparece. Para testar o Google, é preciso um development build:
- Android: `pnpm --filter mobile exec expo run:android` no emulador com imagem Google Play ou num Android por USB. Precisa de Android SDK e JDK 17 na máquina (não verificado aqui) e do SHA-1 do keystore de debug cadastrado.
- iOS: precisa do Apple Developer Program, mais EAS ou um Mac.
- EAS Build (`eas.json` e conta Expo) só entra se o dono quiser (pergunta P8).

## Esquema e contratos

**Migração `apps/api/migracoes/0010_identidades_externas.ts`.**
- `up`:
  - `alter table contas alter column senha_hash drop not null`;
  - `create table identidades_externas` com:
    - `conta_id uuid not null references contas(id) on delete cascade`;
    - `provedor text not null`, com check `provedor in ('google')`;
    - `sub text not null`, com check `char_length(sub) between 1 and 255`;
    - `criada_em timestamptz not null`;
    - PK `identidades_externas_pkey (provedor, sub)` e unique `identidades_externas_conta_provedor_key (conta_id, provedor)`;
  - índice `identidades_externas_conta_id_idx`.
- `down` (padrão de `migracoes/README.md`):
  - trava `contas` e `identidades_externas` com `access exclusive`;
  - se houver conta com `senha_hash is null` ou linha em `identidades_externas`, lança o `code` `MIGRACAO_0010_COM_DADOS` com mensagem fixa;
  - senão, remove a tabela e volta o NOT NULL.

**Domínio, em `contas/dominio/portas.ts`.**
```ts
export interface IdentidadeGoogle { readonly sub: string; readonly email: string; readonly emailVerificado: boolean; readonly emitidoEm: Date }
export class ErroDeTokenGoogle extends Error { constructor(readonly motivo: 'invalido' | 'indisponivel') } // mensagem fixa, sem cause
export interface VerificadorDeTokenGoogle { verificar(idToken: string, opcoes?: { idadeMaximaS?: number }): Promise<IdentidadeGoogle> }
// RepositorioDeContas ganha:
buscarPorIdentidade(provedor: 'google', sub: string): Promise<Conta | null>;
salvarComIdentidade(conta: Conta, identidade: { provedor: 'google'; sub: string }, sessaoInicial: SessaoInicial): Promise<void>; // transação; ErroDeEmailDuplicado | ErroDeIdentidadeDuplicada
subDaConta(contaId: ContaId, provedor: 'google'): Promise<string | null>;
listarIdentidades(contaId: ContaId): Promise<{ provedor: string; sub: string; vinculadaEm: Date }[]>;
```
`Conta.senhaHash` passa a `string | null`, e `toJSON` continua sem ele.

**Casos de uso.**
- `entrarComGoogle({ idToken, aceiteDosTermos }, sinal) → { token, criada }`, nesta ordem:
  1. sem verificador, 503 `google_nao_configurado`;
  2. verificar (`invalido` vira `token_google_invalido`, `indisponivel` vira 503);
  3. `emailVerificado` falso dá 403;
  4. `buscarPorIdentidade` acha a conta, e abre a sessão (200);
  5. `Email.validar` falha, `token_google_invalido`;
  6. `existeEmail` dá 409 `email_em_uso`;
  7. `aceiteDosTermos !== true` dá 409 `aceite_obrigatorio`;
  8. `Conta.criar({ senhaHash: null })` e `salvarComIdentidade` (201). Se vier `ErroDeIdentidadeDuplicada` (CA108), busca de novo e abre a sessão (200).
- `excluirConta` e `exportarDados` passam a receber `confirmacao: { senha?: unknown; idTokenGoogle?: unknown }`.
  - Com `idTokenGoogle`: verifica com `idadeMaximaS: 600` e compara com `subDaConta`. Diferente ou inválido, 403 `google_nao_confere`.
  - Com senha e `senhaHash` nulo, confere contra o hash fictício e responde 403 `senha_incorreta`.
- A exportação inclui `identidadesExternas`. A medida soma `BYTES_POR_IDENTIDADE_NA_MEDIDA = 512` por linha.

**HTTP.**
| Rota | Corpo | Respostas |
|---|---|---|
| `POST /sessoes/google` (pública) | `{ idToken: string 1..4096, aceiteDosTermos?: boolean }`, fechado | 200/201 `{token}` (schema `RESPOSTA_COM_TOKEN`); 400; 401 `token_google_invalido`; 403 `email_nao_verificado`; 409 `aceite_obrigatorio` ou `email_em_uso`; 429; 503 `google_indisponivel` (`retry-after: 10`) ou `google_nao_configurado` (`retry-after: 300`) |
| `POST /contas/eu/exclusao`, `/exportacao` | `{ senha?: string\|null }` ou `{ idTokenGoogle: string ≤4096 }`, `maxProperties: 1` | Como hoje, mais 403 `google_nao_confere` e 503 `google_*` |

Exportação v1: `identidadesExternas: [{ provedor: 'google', sub, vinculadaEm }]`, no schema fechado.

**Config da API.** `GOOGLE_CLIENT_IDS` recebe os client IDs Web e iOS separados por vírgula, cada um no formato `^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$` (vazio desliga). Formato inválido derruba a partida com `ErroDeConfiguracao`, sem repetir o valor.

**Adaptador** `contas/adaptadores/google/verificador-jose.ts`:
- `createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), { timeoutDuration: 5000, cooldownDuration: 30000, cacheMaxAge: 600000 })`, com as chaves injetáveis;
- `jwtVerify` com `algorithms: ['RS256']`, `issuer`, `audience`, `clockTolerance: 30`, `currentDate: relogio.agora()`, `maxTokenAge` e `requiredClaims: ['sub','iat','exp','email']`;
- mapeamento dos erros: `ERR_JWKS_TIMEOUT`, `ERR_JWKS_INVALID` e erro que não é do `jose` (rede) viram `indisponivel`; os demais erros do `jose` viram `invalido`. Nunca repassa o erro do `jose`, que carrega o `payload`.

**App.**
- Variáveis `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` e `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (não são segredo), lidas com acesso estático, como `urlDaApi`.
- Porta `LoginGoogle { disponivel(): boolean; obterIdToken(): Promise<{tipo:'sucesso', idToken, email} | {tipo:'cancelado'} | {tipo:'sem_play_services'} | {tipo:'falha'}> }`.
- Adaptador nativo: carrega o pacote por `require` dentro de `try` só se não for Expo Go (`Constants.executionEnvironment`) e se o TurboModule existir (o nome `RNGoogleSignin` não foi verificado). Chama `configure({ webClientId, iosClientId })` uma vez, depois `hasPlayServices`, `signIn` e, sem esperar, `signOut`.
- O secure-store ganha a chave `trampoja.metodo` (`senha` | `google`), gravada e apagada junto do token. Sem ela, vale `senha`.

## Etapas

`A/` = `apps/api/src/`, `M/` = `apps/mobile/`. "D" é o designer. Sem brief, os CAs são os deste plano.

| # | Etapa | Arquivos | Verificação | Responsável | Grupo | Sensível | CAs |
|---|---|---|---|---|---|---|---|
| 1 | Linha de base no ramo `login-google` | — | `pnpm typecheck && pnpm lint && pnpm test` (anotar contagens) | lead | 1 | não | CA110 |
| 2 | API: `jose` 6.2.18 exato; `GOOGLE_CLIENT_IDS` no config; redact de `idToken`, `idTokenGoogle`, `sub`; `jose` proibido no núcleo | `apps/api/package.json`, `pnpm-lock.yaml`, `A/config.ts`, `A/config.test.ts`, `apps/api/.env.example`, `A/compartilhado/http/logger.ts`, `A/compartilhado/http/logger.test.ts`, `A/compartilhado/arquitetura.test.ts` | `pnpm --filter api exec vitest run src/config.test.ts src/compartilhado` | dev (opus) | 2 | **sim** (config, logs) | CA104, CA106 |
| 3 | Telas e textos pela spec: botão Google em Entrada, Entrar e Cadastro; confirmação de criação; variante "Confirmar com Google" em Excluir e Exportar; textos e chaves de erro (`token_google_invalido`, `email_nao_verificado`, `email_com_senha`, `google_nao_confere`, `google_indisponivel`, `google_nao_configurado`, `sem_play_services`); asset do "G" em PNG (sem `react-native-svg`) | `M/src/telas/{Entrada,Entrar,Cadastro,ExcluirConta,ExportarDados}.tsx`, `M/src/telas/tipos.ts`, `M/src/componentes/` (arquivos novos pela spec + `index.ts`), `M/src/textos/pt-BR.ts`, `M/assets/` (G), `M/src/telas/login-google.test.tsx` (novo) | `pnpm --filter mobile exec jest src/telas src/componentes`; `pnpm --filter mobile typecheck` | D | 2 | não | CA99, CA100, CA103 |
| 4 | Domínio e casos de uso da API (contrato acima) com repositório e verificador em memória; BDD `it('CA10x — Dado…')` para CA100–CA104 e CA108 | `A/modulos/contas/dominio/{conta.ts,conta.test.ts,portas.ts}`, `A/modulos/contas/adaptadores/memoria/{repositorios-memoria.ts,verificador-google-memoria.ts}`, `A/modulos/contas/aplicacao/casos-de-uso.ts`, `A/modulos/contas/aplicacao/login-google.bdd.test.ts` (novo) | `pnpm --filter api exec vitest run src/modulos/contas` | dev (opus) | 3 | **sim** (autenticação, dado pessoal) | CA100–CA104, CA108 |
| 5 | App: dependências `@react-native-google-signin/google-signin` 17.0.0 e `expo-dev-client` (versão do `expo install`, gravada exata); `android.package`/`ios.bundleIdentifier` (P9); plugin com `iosUrlScheme` só com o ID iOS definido (`app.config.ts`); mock do pacote que lança no `setup-jest` | `M/package.json`, `pnpm-lock.yaml`, `M/app.json`, `M/app.config.ts`, `M/src/testes/app-config.test.ts`, `M/.env.example`, `M/src/testes/setup-jest.ts` | `pnpm --filter mobile exec expo install --check`; `pnpm --filter mobile exec jest src/testes/app-config.test.ts src/testes/qa/fronteiras-qa.test.ts src/testes/dependencias-de-producao.test.ts src/testes/sem-dado-pessoal.test.tsx` | dev | 3 | não (dependência: ver seguranca) | CA105, CA106, CA110 |
| 6 | Migração 0010, tabelas e repositório Postgres (`salvarComIdentidade` em transação; 23505 por nome de constraint: PK → `ErroDeIdentidadeDuplicada`, e-mail → `ErroDeEmailDuplicado`; `excluirRegistrosDaConta` apaga `identidades_externas` antes de `contas`) | `apps/api/migracoes/0010_identidades_externas.ts`, `apps/api/migracoes/README.md`, `A/modulos/contas/adaptadores/postgres/{tabelas.ts,repositorios-postgres.ts,repositorios-postgres.integracao.test.ts}`, `A/compartilhado/banco/migrador.integracao.test.ts` | `docker compose up -d banco && pnpm --filter api migrar -- --teste && pnpm --filter api exec vitest run --config vitest.integracao.config.ts src/modulos/contas src/compartilhado/banco`; `migrar -- --baixar` com e sem dados | dev (opus) | 4 | **sim** (migração, dado pessoal) | CA102, CA104, CA108 |
| 7 | Adaptador `jose`, testado com chaves RSA locais: assinatura, `iss`, `aud`, `exp`, `iat`/`maxTokenAge`, `email_verified` (booleano), `kid` desconhecido, JWKS fora do ar → `indisponivel`, erro sem payload | `A/modulos/contas/adaptadores/google/verificador-jose.ts`, `A/modulos/contas/adaptadores/google/verificador-jose.test.ts` | `pnpm --filter api exec vitest run src/modulos/contas/adaptadores/google` | dev (opus) | 4 | **sim** (autenticação) | CA101, CA105 |
| 8 | App: config do Google, porta `LoginGoogle`, adaptador nativo e fake; provedor no `provedores.tsx` e nos auxiliares de render | `M/src/api/config.ts`, `M/src/api/config-google.test.ts` (novo), `M/src/estado/login-google.ts` (novo), `M/src/estado/login-google.test.ts` (novo), `M/src/testes/login-google-falso.ts` (novo), `M/src/estado/provedores.tsx`, `M/src/testes/renderizar.tsx`, `M/src/testes/render-router.tsx` | `pnpm --filter mobile exec jest src/estado/login-google.test.ts src/api/config-google.test.ts`; `pnpm --filter mobile typecheck` | dev (opus) | 4 | **sim** (autenticação) | CA105, CA106, CA109 |
| 9 | API HTTP e composição: rota `POST /sessoes/google` (401 na rota, como `credenciais_invalidas`); corpo de confirmação nas duas rotas; schema da exportação; fachada recebe `verificadorGoogle?`; `ROTAS_PUBLICAS` ganha a rota; `servidor.ts` cria o verificador `jose` só com IDs | `A/modulos/contas/adaptadores/http/{rotas.ts,rotas.test.ts}`, `A/modulos/contas/index.ts`, `A/composicao.ts`, `A/composicao.test.ts`, `A/servidor.ts`, `A/servidor.test.ts` | `pnpm --filter api test && pnpm --filter api typecheck && pnpm --filter api build` | dev (opus) | 5 | **sim** (entrada pública, sessão) | CA99–CA104, CA106, CA107 |
| 10 | App: cliente da API (`entrarComGoogle`; `excluirConta`/`exportarDados` com `ConfirmacaoDeIdentidade = {senha} \| {idTokenGoogle}`) e tradução dos códigos novos | `M/src/api/{contas.ts,tipos.ts,contas.test.ts,endpoints.test.ts}`, `M/src/estado/{erros.ts,erros.test.ts}` | `pnpm --filter mobile exec jest src/api src/estado/erros.test.ts` | dev | 5 | **sim** (sessão) | CA99, CA103 |
| 11 | App: método da sessão no secure-store (`gravar(token, conta?, metodo?)`, `lerMetodo`, apagar as 3 chaves, tudo ou nada); `sessao.entrar(token, email, metodo)` e `sessao.metodo()`; hooks `useEntrarComGoogle` (ocioso → google → enviando → confirmar; ID token só num `useRef`, zerado ao cancelar, no sucesso e ao desmontar; `networkMode: 'always'`, `retry: 0`, `gcTime: 0`) e confirmação Google em `useExcluirConta`/`useExportarDados` | `M/src/estado/{armazenamento-token.ts,armazenamento-token.test.ts,sessao.tsx,sessao.test.tsx}`, `M/src/estado/consultas/{conta.ts,conta.test.tsx}` | `pnpm --filter mobile exec jest src/estado src/testes/qa/seguranca-l3.test.tsx src/testes/qa/conta-l1.test.tsx` | dev (opus) | 6 | **sim** (token, sessão) | CA99, CA100, CA103, CA104, CA109 |
| 12 | Contêineres: Entrada, Entrar e Cadastro com o botão e a confirmação (respeitando o retorno D43/CA50 com o e-mail do Google); Excluir e Exportar escolhem senha ou Google por `sessao.metodo()`; testes de rota com fake de `fetch` e fake do Google | `M/src/app/(publico)/{entrada,entrar,cadastro}.tsx`, `M/src/app/(app)/perfil/{excluir,exportar}.tsx`, `M/src/testes/rotas/login-google.test.tsx` (novo) | `pnpm --filter mobile exec jest src/testes/rotas/login-google.test.tsx src/testes/rotas src/testes/qa` | dev (opus) | 7 | **sim** (autenticação) | CA99, CA100, CA102, CA103, CA106 |
| 13 | Verificação completa e builds | — | `pnpm typecheck && pnpm lint && pnpm test`; `pnpm --filter api test:integracao`; `pnpm --filter api build`; `pnpm --filter mobile build` | dev, depois o lead | 8 | não | CA110 |
| 14 | Docs: README (env da API e do app, endpoint, rate limit, LGPD, seção "Development build para o Google"); decisões; CLAUDE.md ("Dados de teste (app)" e "Dado pessoal" com `identidades_externas.sub`) | `README.md`, `docs/produto/decisoes.md`, `CLAUDE.md` | leitura | lead | 8 | não | CA106, CA110 |
| 15 | Aparelho (depois das pendências fora do código): Expo Go sem botão; dev build Android: primeira entrada com confirmação, segunda entrada, e-mail com senha (409), excluir e exportar com Google, sair e entrar de novo com escolha de conta | — (resultado no relatório) | roteiro | lead + dono | 9 | não | CA99, CA100, CA102, CA103, CA109, CA110 |

Paralelismo: grupo 2 = 2 ‖ 3; grupo 3 = 4 ‖ 5 (5 depende do lock da 2); grupo 4 = 6 ‖ 7 ‖ 8; grupo 5 = 9 ‖ 10 (10 depende das chaves de erro da 3). Se a spec atrasar, a 3 desliza até antes da 10 sem bloquear a API.

## Pontos para o seguranca

- `aud` restrito a `GOOGLE_CLIENT_IDS`, para não aceitar token de outro app. Conferir `iss` nas duas grafias e só RS256. Não seguir `jku`/`x5u`; o `jose` usa só a URL fixa.
- Erros do `jose` trazem `payload` (com `email` e `sub`). O adaptador cria `ErroDeTokenGoogle` novo, sem `cause`. Conferir o log de cada recusa.
- Pré-sequestro (CA102): sem vínculo automático. Conferir que nenhum caminho grava identidade numa conta existente.
- Conta só-Google: `POST /sessoes` passa pelo hash fictício (mesmo tempo) e continua contando no teto da D31.
- Reautenticação: `iat` de até 10 min, `sub` igual ao vinculado e 403, não 401. O app chama `signOut` depois de cada uso (CA109), então a próxima confirmação pede a conta de novo.
- Repetição do ID token: ele vale cerca de 1 h. Quem o obtém entra na conta. Mitigações: só HTTPS em produção, redact, nenhum armazenamento no app. Premissa: sem `nonce` nesta entrega.
- DoS pelo JWKS: token de até 4096 caracteres antes de qualquer parse. `kid` desconhecido faz uma busca no máximo a cada 30 s. O timeout é de 5 s.
- App:
  - o ID token nunca entra em `variables` depois do uso, rota, `testID`, secure-store ou log;
  - a chave `trampoja.metodo` segue o marcador de instalação (S2);
  - a detecção do Expo Go falha fechada (sem botão).
- Dependências novas: `jose` na API; `@react-native-google-signin/google-signin` (pods nativos GoogleSignIn e AppCheckCore, sem npm transitivo) e `expo-dev-client` no app. Conferir CA52.

## Riscos e como reverter

- Desligar sem deploy de código: tirar `GOOGLE_CLIENT_IDS` da API e as `EXPO_PUBLIC_GOOGLE_*` do app. O botão some, e a rota responde 503. Custo: as contas só-Google ficam sem entrar até religar (avisar o dono).
- Reverter a 0010: o `down` aborta se existir conta Google. Para reverter, antes é preciso excluir essas contas (D25), o que apaga os dados delas. Com zero contas Google, a reversão é limpa.
- O SDK legado do Android pode ser removido pelo Google: trocar o adaptador de `login-google.ts` pela opção B. O contrato da API não muda.
- `aud` no iOS (ID Web ou iOS): não verificado. Por isso os dois IDs entram em `GOOGLE_CLIENT_IDS`.
- Token em cache no Android que vença o `maxTokenAge` de 10 min da reautenticação: não verificado. Na etapa 15, se acontecer, subir para 3600 s e registrar.
- O `+native-intent.tsx` pode receber o retorno `com.googleusercontent.apps…` no iOS (não verificado). Ele já devolve o caminho como veio. Conferir no aparelho iOS quando houver build.
- App Store (regra 4.8): publicar no iOS com o Google exige o Sign in with Apple. Até lá, o build iOS vai sem `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (o botão some, CA106).
- API sem saída para `www.googleapis.com` em produção: 503 `google_indisponivel`. O login com senha não é afetado.

## Perguntas em aberto e premissas adotadas

Decisões para o dono (o lead registra a partir da D76), com a recomendação:
- P1. Biblioteca do app: `@react-native-google-signin/google-signin` 17.0.0 + `expo-dev-client`. **Recomendo.** O login Google só funciona em development build; o Expo Go continua para o resto.
- P2. Verificação na API: `jose` 6.2.18. **Recomendo.**
- P3. E-mail que já tem conta com senha: sem vínculo automático (409, "entre com e-mail e senha"). **Recomendo.** O vínculo dentro da conta logada fica para outra entrega, se o dono quiser.
- P4. Primeira entrada: confirmação de criação com o texto do aceite (D27), sem caixa de seleção e sem registro na API. Idade mínima pelos termos (D28). **Recomendo.**
- P5. Excluir e exportar conta Google: novo ID token (até 10 min, mesmo `sub`), escolhido pelo método da sessão. **Recomendo.**
- P6. Conta Google sem senha, sem "definir senha" nesta entrega. **Recomendo.**
- P7. A troca de e-mail no Google não atualiza `contas.email`: a conta é achada pelo `sub`. **Recomendo.**
- P8. Development build:
  - testar o Google no Android (emulador ou aparelho) com `expo run:android` local. **Recomendo;**
  - EAS Build só se o dono não quiser instalar Android SDK e JDK 17;
  - iOS só com Apple Developer Program.
- P9. Identificadores permanentes da loja, `android.package` e `ios.bundleIdentifier`: sugiro `br.com.trampoja.app`, se o dono controlar o domínio `trampoja.com.br`. É preciso confirmar.
- P10. iOS na loja: o Google entra no iOS só junto com o Sign in with Apple, em plano próprio. **Recomendo.** O lançamento iOS vai sem o Google até lá.

Pendências fora do código (dono):
1. Google Cloud Console, projeto próprio:
   - tela de consentimento OAuth (externa), com nome do app, e-mail de suporte, logo, domínio autorizado e URL da política de privacidade hospedada (já pendente na D32);
   - escopos `openid`, `email` e `profile`, não sensíveis;
   - em "Testing", cadastrar os testadores e publicar antes do lançamento.
2. Client IDs:
   - **Web**: vira `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` e entra em `GOOGLE_CLIENT_IDS`; não precisa de segredo;
   - **Android**: pacote da P9 + SHA-1 do keystore de debug do build. O SHA-1 sai de `keytool -list -v -keystore apps/mobile/android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android` depois do primeiro `expo run:android`. Depois, outro client ID com o SHA-1 da chave de upload e da chave de assinatura do Play;
   - **iOS**: bundle ID; vira `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, entra em `GOOGLE_CLIENT_IDS` e gera o `iosUrlScheme`.
3. Preencher `apps/api/.env` e `apps/mobile/.env`. No servidor de produção, liberar a saída HTTPS para `www.googleapis.com`.
4. Máquina com Android SDK, JDK 17 e emulador com imagem Google Play (ou EAS), e Apple Developer Program para o iOS.
5. Revisão jurídica: política e termos (rascunhos em `docs/produto/legal/`) passam a citar o login Google e os dados recebidos (e-mail e identificador do Google), exigência da política de dados de usuário das APIs do Google.

Premissas:
- Sem `nonce` nem `hd`.
- O app pede os escopos padrão, mas a API só guarda e-mail e `sub`: nome e foto do Google não são usados.
- A spec define textos e visual. Este plano define só os estados:
  - botão normal, ocupado, sem conexão e oculto;
  - confirmação de criação, com e-mail, aceite, "Criar conta" e "Cancelar";
  - erros: cancelado (silencioso), sem Play Services, e-mail com senha, e-mail não verificado, falha genérica, Google indisponível ou não configurado, 429;
  - Excluir e Exportar com "Confirmar com Google" e o erro "outra conta Google".

## ADR

**ADR-012 — Login com Google: SDK nativo, verificação local do ID token e identidades externas.**
- Contexto: o dono pediu login Google. O app roda no Expo Go (D75), e o cadastro não confirma e-mail.
- Decisão:
  - no app, `@react-native-google-signin/google-signin` atrás da porta `LoginGoogle`, com development build;
  - na API, ID token verificado com `jose` (JWKS remoto com cache) atrás da porta `VerificadorDeTokenGoogle`;
  - identidade guardada em `identidades_externas (provedor, sub)`, com `senha_hash` opcional;
  - sessão igual à atual (`{token}` opaco);
  - sem vínculo automático por e-mail;
  - reautenticação pelo método da sessão, com token Google de até 10 min.
- Consequências:
  - o Google não aparece no Expo Go;
  - a tabela recebe o Apple sem nova migração de modelo (só o check do provedor);
  - a troca da biblioteca nativa fica num arquivo;
  - o `down` da 0010 exige zero contas Google.
- Alternativas: `expo-auth-session` (obsoleto e sem Expo Go), OAuth web pela API (segredo e redirect https) e `google-auth-library` (árvore maior).
