# Vistoria de segurança pré-release (2026-11-25)

Pedido do dono: vistoria de segurança com a equipe, pesquisar os protocolos que fazem sentido para o projeto e aplicar. Quatro revisões do `seguranca` em paralelo (rodada 1): API autenticação e configuração (S-A), API controle de acesso e entrada (S-B), app mobile (S-C) e LGPD, segredos, dependências e cadeia de suprimentos (S-D).

## Protocolos usados como checklist

| Protocolo | Onde se aplica |
|---|---|
| OWASP ASVS 5.0 (V1, V2, V6, V7, V8, V9, V10, V11, V12, V13, V16) | API |
| OWASP API Security Top 10 2023 (API1 a API9) | API |
| OWASP Password Storage Cheat Sheet | hash de senha |
| OWASP Secure Headers / REST Security Cheat Sheet | headers da API |
| OWASP MASVS 2.x (STORAGE, CRYPTO, AUTH, NETWORK, PLATFORM, CODE, RESILIENCE, PRIVACY) | app |
| OWASP Top 10 2025 A03 (Software Supply Chain Failures), OpenSSF Scorecard, SLSA nível 1 | repositório e CI |
| LGPD (arts. 6º, 7º, 9º, 18, 37, 41, 46, 48), Res. CD/ANPD 2/2022 e 15/2024, Marco Civil art. 15 | dados pessoais |
| Apple App Review 1.2 e política de UGC do Google Play | conteúdo de usuário |

## O que já atendia (conferido no código)

Sem IDOR/BOLA, mass assignment, injeção SQL ou ReDoS; scrypt N=2^17,r=8,p=1; token de sessão de 256 bits guardado como SHA-256; OIDC do Google com RS256 fixo, `iss`, `aud`, `exp`, `email_verified`; três freios de força bruta; logs com redact; `sslmode=verify-full`; sem CORS nem cookie; no app, token no secure-store `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, backup sem o secure-store, sem cleartext em release, deep links filtrados, sem WebView; nenhum segredo no histórico do git.

## Etapas (aplicadas nesta vistoria)

Grupo único, três `dev` em paralelo com arquivos disjuntos. Todas sensíveis.

### Etapa 1 — Transporte e configuração HTTP da API (S-A1, S-A3, S-A4, S-B2, S-B7)

- CA1. `requestTimeout` 30 s, `connectionTimeout` 60 s, `headersTimeout` 15 s e `maxConnections` no servidor; teste confere valores não nulos.
- CA2. Toda resposta (inclusive 404 e erro) sai com `cache-control: no-store`, `x-content-type-options: nosniff`, `content-security-policy: default-src 'none'; frame-ancestors 'none'`, `referrer-policy: no-referrer` e `cross-origin-resource-policy: same-origin`.
- CA3. URL malformada (`FST_ERR_BAD_URL`) responde `400 {"erro":"requisicao_invalida"}` sem ecoar o caminho.
- CA4. `bodyLimit` global de 64 KiB; corpo maior responde 413 no formato `{erro}`.
- CA5. O limite por conta roda antes da validação do schema: requisição recusada pelo schema também conta.
- CA6. A querystring de `GET /busca` recusa chave desconhecida, como as demais rotas.

### Etapa 2 — Domínio e banco da API (S-A2, S-B3, S-B5, S-B8)

- CA7. Cadastro recusa senha comum (lista embutida, comparação em minúsculas NFC, mais termos do produto) com motivo `invalido` no campo `senha`; o login não confere a lista. O app mostra texto próprio para esse motivo.
- CA8. Textos de uma linha (nome, cidade, título, habilidade, categoria) recusam controles C0/C1, bidi override/isolate e caracteres de largura zero; textos longos aceitam `\n`, `\r`, `\t` e ZWJ de emoji, mas recusam o resto. Textos gravados em NFC.
- CA9. Migração nova com índices em `trampos (autor_id, …)` e `candidaturas (freelancer_id, …)`.
- CA10. CHECKs de tamanho no banco para textos de `trampos`, `candidaturas` e `servicos`, iguais aos limites do domínio.

### Etapa 3 — App, repositório e cadeia de suprimentos (S-C2, S-C3, S-C5, S-D1 parcial, S-D2, S-D3, S-D6 a S-D11)

- CA11. `android.blockedPermissions` remove `SYSTEM_ALERT_WINDOW`, armazenamento externo e biometria do release.
- CA12. Config plugin desliga a miniatura nos recentes (Android 13+) sem bloquear print.
- CA13. Política diz exatamente o que fica no aparelho (token, impressão do e-mail, método e modo).
- CA14. `build:producao` falha se os textos legais ainda forem rascunho ou tiverem marcadores `[...]`.
- CA15. Existem `SECURITY.md`, `docs/seguranca/resposta-a-incidentes.md` (Res. ANPD 15/2024) e `docs/seguranca/registro-de-operacoes.md` (art. 37).
- CA16. CI no GitHub Actions (typecheck, lint, test, integração, audit, gitleaks) com `permissions: contents: read` e actions fixadas por SHA; Dependabot semanal.
- CA17. `.gitignore` cobre keystores, `credentials.json`, `google-services.json`, chaves e `**/.claude/agent-memory/`; Biome respeita o `.gitignore`.
- CA18. Overrides de `node-forge` ≥ 1.4.3 e `fast-uri` corrigido; defesas do pnpm escritas no `pnpm-workspace.yaml`; `pnpm audit --prod` sem advisory alto.

## Pendentes (decisão do dono ou feature com plano próprio)

| ID | Severidade | O que falta | Por que não entrou |
|---|---|---|---|
| S-D1 / S-C1 | ALTA (release) | preencher controlador, CPF/CNPJ, canal do titular, hospedagem, prazos e foro nos textos legais | dado do dono; o CA14 impede o build de produção até lá |
| S-B1 | MÉDIA | bloquear e denunciar usuário (exigência das lojas para UGC) | feature com tela; `arquiteto` + `designer` |
| S-D4 | MÉDIA | destino e guarda de logs (6 meses) e backups; ids excluídos guardados pelo prazo dos backups | depende do deploy; muda a ADR-007 |
| S-A5 | BAIXA | troca de senha, "sair de todos os aparelhos", inatividade | feature |
| S-B4 | BAIXA | paginar `/trampos/:id/candidaturas`, `/candidaturas/minhas`, `/servicos/meus`, `/conversas`; teto de candidaturas | muda contrato com o app |
| S-B6 | BAIXA | avaliação inflada por par combinado | regra de produto |
| S-C4 / S-C6 | BAIXA | pipeline de release (EAS ou keystore por variável), R8 fixado por config | ainda não há release nativo |
| S-C7, S-C8 | INFORMATIVA | pinning (não recomendado), atualização forçada | futuro |
| S-B2 (resíduo) | BAIXA | limite grosso por IP nas rotas autenticadas (401 em massa com token bem formado custa um SELECT) | lugar certo é o proxy/WAF do deploy, junto com o S-D4 |

## Condições para o release (rodada 2 do `seguranca`)

- A trava dos textos legais e a exigência de `https://` só valem com `TRAMPOJA_BUILD=producao`. O pipeline de release nativo (S-C4: EAS ou `gradlew assembleRelease`) precisa ligar essa variável, ou passa por cima das duas.
- Antes de publicar, preencher também os marcadores do `SECURITY.md` e de `docs/seguranca/*.md`, que a trava do build não lê.
- S-B1 e S-D4 (MÉDIA) precisam de correção ou de aceitação do dono como risco antes do release.

## Resultado

Rodada 2 do `seguranca`: 28 IDs corrigidos e 1 parcial (S-B2, resíduo BAIXA acima), sem achado novo CRÍTICA ou ALTA. `pnpm audit --prod`: de 31 (8 altas) para 2 moderadas, só no tooling de teste do app (glob e minimatch via jest), esperando o SDK subir.
