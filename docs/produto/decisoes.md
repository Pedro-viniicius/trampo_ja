# Decisões do dono

Registro de decisões de produto e técnicas. Decisão registrada não se reabre sem fato novo.

## 2026-10-20 — MVP, entrega 1 (fundação e backend)

Aprovado pelo dono o plano `docs/produto/planos/mvp-trampo-ja.md` e a spec `docs/produto/specs/mvp-trampo-ja.md`, com as premissas abaixo.

1. **Stack:** monorepo pnpm, Node 22, TypeScript estrito. API com Fastify, Kysely + pg, PostgreSQL 16 em Docker, Vitest e Biome. App com Expo (React Native) + Expo Router. Ver ADR-001 no plano.
2. **Rate limit:** `@fastify/rate-limit` no cadastro (`POST /contas`) e no login (`POST /sessoes`).
3. **BDD:** Vitest com cenários nomeados pelo CA (`it('CA4 — Dado…, quando…, então…')`). Sem cucumber.
4. **CA13 literal:** só há conversa entre quem tem candidatura ou contratação. Quem acha um serviço na busca não conversa com o freelancer no MVP.
5. **Categorias:** lista fechada com 10 itens: Reformas e reparos, Design, Aulas e reforço, Entregas e transporte, Tecnologia (TI), Eventos, Limpeza e serviços domésticos, Beleza e bem-estar, Fotografia e vídeo, Outros.
6. **Valor do trampo:** valor único em centavos; prazo é data limite opcional. Faixa de valor fica fora do MVP.
7. **Cidade do serviço:** opcional; o app preenche com a cidade do perfil. Filtro por cidade não traz serviço sem cidade.
8. **Acesso sem login:** busca e detalhes exigem conta.
9. **Perfil completo:** publicar trampo, ofertar serviço e candidatar-se exigem perfil completo (nome, cidade e ao menos uma habilidade). A regra fica na API, não só no app.
10. **LGPD:** exclusão e exportação de conta ficam fora do MVP e entram antes da publicação nas lojas.
11. **Entregas:** o MVP é dividido em entrega 1 (backend, CA1–CA15) e entrega 2 (app mobile, CA16), planejada em `docs/produto/planos/mvp-trampo-ja-app.md`.

## 2026-10-20 — Identidade visual

- **Cores do app:** gradiente `linear-gradient(90deg, #1A7FF6 0%, #AF6FF1 100%)`, extraído da logo. Azul `#1A7FF6` e roxo `#AF6FF1` são as cores primárias.
- **Logo:** `logo.svg` na raiz do projeto (na entrega 2 vai para os assets do app). Atenção: o arquivo é um SVG que embute uma imagem JPEG de 1254×1254 px, não um vetor; serve para ícone e splash, mas não escala sem perda. Pedir ao dono o vetor original se houver.
- **Fonte:** não definida; o app usa a fonte do sistema até o dono informar a do protótipo.

## 2026-10-20 — MVP, entrega 2a (app mobile)

Aprovado pelo dono o plano `docs/produto/planos/mvp-trampo-ja-app.md` (entrega 2a: fundação, conta, perfil, início, busca e detalhes), com as premissas abaixo. A entrega 2b (publicação, candidaturas, conversas) será planejada em `docs/produto/planos/mvp-trampo-ja-app-2b.md`.

12. **Estado de servidor no app:** `@tanstack/react-query` aprovado como única biblioteca fora do Expo.
13. **Contagem de resultados da busca:** "{n} resultados" conta só o que já carregou, com "+" quando há mais; a API não devolve total.
14. **Fonte e ícones:** fonte do sistema e Ionicons (`@expo/vector-icons`) até o dono informar a fonte e o estilo de ícones do protótipo.
15. **Fronteira no app:** rotas em `apps/mobile/src/app/` são contêineres do dev; telas e componentes em `src/telas/` e `src/componentes/` são apresentacionais do designer; `src/api/` e `src/estado/` são regra de negócio.

## 2026-10-21 — App no Expo SDK 57

16. **Versão do Expo (D16, substituída pela 75):** App no Expo SDK 57 até o Expo Go da loja suportar o 58; subir depois. O Expo Go da App Store no iPhone do dono ainda abre só o SDK 57 e recusava o projeto no 58.

## 2026-10-21 — MVP, entrega 2b (publicação, candidaturas e meus anúncios)

Aprovado pelo dono o plano `docs/produto/planos/mvp-trampo-ja-app-2b.md`.

17. **Corte 2b/2c:** a 2b cobre publicar, ofertar, candidatar-se, candidaturas (minhas, recebidas e aceite), meus trampos e meus serviços; a 2c (`docs/produto/planos/mvp-trampo-ja-app-2c.md`) cobre as conversas, CA12, CA13 e o fechamento do CA16.
18. **Prazo do trampo** como campo de texto `dd/mm/aaaa` no MVP, sem seletor de data nativo (evita dependência nova).
19. **Sem mudança na API na 2b:** o app deriva o papel (autor ou candidato) das listas `/trampos/meus`, `/servicos/meus` e `/candidaturas/minhas` (ADR-003 no plano); nomes de terceiros por `GET /perfis/:id` com cache.

## 2026-10-21 — MVP, entrega 2c (conversas)

Aprovado pelo dono o plano `docs/produto/planos/mvp-trampo-ja-app-2c.md` (ADR-004: polling incremental no cache, com mensagens pendentes locais).

20. **Conversas sem mudança na API:** atualização por polling a cada 5 s na conversa (dobra a cada falha de rede ou 5xx, até 60 s) e a cada 30 s na lista, só com a tela focada e o app ativo. SSE ou push ficam para depois do MVP.
21. **Sem id de idempotência no envio:** antes de reenviar uma mensagem que falhou, o app consulta as mensagens novas e só reenvia se a dela não chegou. O risco residual de duplicata (mesma conta em dois aparelhos, mesmo texto, durante uma falha) é aceito; um `idCliente` na API só entra se houver duplicata relatada.
22. **"Conversar" no detalhe do serviço por tentativa:** o botão aparece para quem não é o autor; sem vínculo, a API responde 403 e o app mostra o texto literal do CA13 e desabilita o botão. Esconder antes exigiria um endpoint de vínculo.
23. **"Conversar" em toda candidatura recebida** (pendente, aceita e recusada), como a API permite e como o lado do freelancer já faz.
24. **Risco aceito (S1 da 2c, MÉDIA):** a API continua sem limite de volume por conta em `POST /conversas/:id/mensagens` e `POST /conversas` até o release externo (junto com a S3 da entrega 1). No app, o cache de mensagens ganha um teto de mensagens mantidas por conversa.

## 2026-10-22 — Pré-lançamento nas lojas

Aprovado pelo dono o plano `docs/produto/planos/pre-lancamento-lojas.md` (entrega L1 completa; L2 a L4 em escopo resumido; ADR-005: exclusão orquestrada pela composição numa transação, sem FK entre módulos) e a spec `docs/produto/specs/pre-lancamento-lojas.md`, com as divergências resolvidas pelo plano.

25. **Exclusão de conta:** imediata, definitiva, sem prazo de carência e confirmada com a senha. Numa só transação, apaga conta, sessões (todos os aparelhos), perfil, trampos (com as candidaturas recebidas), serviços, candidaturas da conta e as conversas inteiras de que ela participa (as mensagens dos dois lados). Senha errada responde 403 `senha_incorreta`.
26. **Exportação de dados:** JSON `trampo-ja.exportacao.v1`, pedido com a senha, só com dados da própria conta (sem hash, token ou texto de terceiros). O app grava um arquivo temporário, abre a folha de compartilhamento do sistema e apaga o arquivo. Dependência nova aprovada: `expo-sharing` (plano B, se o Expo Go do SDK 57 não trouxer: compartilhar como texto).
27. **Aceite dos termos:** só pelo texto "Ao criar a conta, você concorda com…" no cadastro, com links, sem caixa de seleção e sem registro na API; vale a versão vigente na data de criação da conta.
28. **Textos legais:** política de privacidade e termos de uso como RASCUNHO em `docs/produto/legal/`, com marcadores para a identidade do controlador (nome, CPF/CNPJ, e-mail de contato, foro e hospedagem) até a revisão jurídica. Idade mínima adotada: 18 anos (recomendação aceita na aprovação do plano; o dono pode mudar).
29. **Limite de volume por conta na API** (chave `contaId`): leituras 600/min; mensagens 30/min; publicação de trampo, serviço e candidatura 30/h; exclusão e exportação 5 a cada 15 min; demais escritas 60/min. Acima, 429 com `retry-after`. Fecha a D24 e a S3 da entrega 1. Ajuste técnico na revisão (S8): `DELETE /sessoes` (sair) fica fora do limite por conta, para o logout nunca receber 429; a exportação roda uma por vez por processo. Em 2026-10-23 o dono aprovou também um teto diário de 1000 mensagens por conta a cada 24 h em `POST /conversas/:id/mensagens`, somado aos 30/min (fecha a parte MÉDIA da S1 da L1: a exportação passa a crescer devagar e em linha reta; o resíduo BAIXA, exportação sem teto de tamanho, fica para a L3 com gatilho).
30. **Anúncios (L2):** trampo editável só enquanto aberto e sem candidaturas; "encerrar" vale para trampo aberto ou em andamento, recusa as pendentes, tira da busca e mantém as conversas; excluir só trampo aberto; serviço pode ser editado ou excluído, sem pausa; só candidatura pendente pode ser retirada.
31. **Bloqueio de login (L3):** o limite por e-mail passa a ser por e-mail+IP (10 a cada 15 min), com teto de 100 por hora por e-mail.
32. **Corte:** L1 (conta, privacidade e limites), L2 (anúncios e candidaturas), L3 (endurecimento de segurança), L4 (qualidade).

Pendências fora do código: hospedar na web a política de privacidade e a página de pedido de exclusão (exigências da Apple e do Google Play), revisão jurídica dos textos e prazo de guarda dos registros de acesso (Marco Civil, 6 meses).

## 2026-10-23 — Pré-lançamento L2 (anúncios e candidaturas)

Aprovado pelo dono o plano `docs/produto/planos/pre-lancamento-l2.md` (ADR-006: concorrência nas escritas de anúncio), com as divergências da spec resolvidas pelo plano: encerrar vale para trampo aberto ou em andamento; o motivo de não poder excluir é "Só trampo aberto pode ser excluído."; o trampo é editável por inteiro ou não é; sem "Pausar serviço".

33. **Trava de versão:** só a edição (`PUT`) leva a `versao` lida pelo app e recebe 409 `conflito_de_versao`. Encerrar, excluir e retirar reaplicam a regra no servidor. `versao` e a contagem de candidaturas aparecem só para o autor. O serviço ganha `versao` na migração `0006`.
34. **Encerrado é estado final:** o trampo encerrado não reabre, não é editado nem excluído e continua em Meus anúncios. Encerrar de novo responde 204 sem mudança. O trampo em andamento cuja contratada excluiu a conta (D25) se resolve encerrando.
35. **Retirar candidatura** apaga a candidatura, que some de Minhas candidaturas. Retirar ou excluir trampo não mexe na conversa já aberta; uma conversa nova depende de outro vínculo (D4). Quem tinha candidatura num trampo excluído só a vê sumir, sem aviso.
36. **Limites:** os `PUT` de anúncio contam em `publicacao` (30/h); excluir, encerrar e retirar contam em `escrita` (60/min).
37. **Conflito na edição:** "Ver versão atual" recarrega o anúncio e mantém os campos que a pessoa já mexeu, sem área "Suas alterações".

## 2026-10-23 — Pré-lançamento L3 (endurecimento de segurança)

Aprovado pelo dono o plano `docs/produto/planos/pre-lancamento-l3.md` (ADR-007: limpeza periódica no processo da API, com lápide de conta excluída), a implementar depois da L2. Premissas aceitas: na atualização com a correção do iOS (S2) todos os aparelhos saem da conta uma vez; o 503 aparece no app como o erro genérico de servidor; órfãos anteriores à L3 não são varridos.

40. **Limpeza periódica** dentro do processo da API, a cada 1 h: apaga as sessões expiradas e, pela lápide `contas_excluidas` (migração `0007`, só id e data), refaz a exclusão de cada conta excluída há mais de 10 min.
41. **Teto da exportação:** 10 MiB, medido no banco. Acima disso, a API responde 409 `exportacao_grande` e o app orienta pedir os dados pelo e-mail de contato, com resposta manual em até 15 dias (LGPD, art. 19, II).
42. **Tempos fixos:** espera máxima de 10 s na fila do scrypt e na da exportação, com 503 `servico_ocupado` e `retry-after` de 10 s. No banco, `statement_timeout` de 10 s, conexão em 5 s e transação ociosa em 30 s.
43. **Retorno depois de "sessão expirada"** só vale para a mesma conta, comparada por uma impressão do e-mail guardada no secure-store junto com o token.
44. **Banco fora da máquina** só com `sslmode=verify-full`. O `semear` só roda em banco local, a não ser com `--permitir-banco-remoto`.

Riscos da L3 aceitos pelo dono em 2026-10-26:
- reverter a `0008` apaga os contadores de tentativas, que vencem em 1 h;
- toda tentativa de login de uma conta existente conta para o teto de 100/h, inclusive a com senha certa;
- depois de 100 tentativas, o 429 de uma conta existente, contra o 401 de uma inexistente, revela que a conta existe. É o mesmo que o 409 `email_em_uso` do cadastro já revela.

## 2026-10-26 — Pré-lançamento L4 (qualidade)

Aprovados pelo dono o plano `docs/produto/planos/pre-lancamento-l4.md` (ADR-008) e a spec `docs/produto/specs/pre-lancamento-l4.md`, com as recomendações.

45. **Limite dos campos de texto** contado em pontos de código, como na API. Ao passar do limite, o texto é cortado e o leitor de tela anuncia.
46. **Autor do trampo** reconhecido pelo detalhe (visão do autor no `GET /trampos/:id`), não mais pela lista "meus". Revê a D19 só para o trampo.
47. **"Meus anúncios" paginado:** 20 por página, até 50, dos mais recentes para os mais antigos, com cursor `(criadoEm, id)`.
48. **Ordem das mensagens (R2)** corrigida no app: a cada ciclo, ele relê os últimos 60 s. A API não muda.
49. **Retirar candidatura** trava o trampo, como encerrar e excluir, e nunca responde `conflito_de_versao`.
50. **Exclusão de conta grande** (condicional): se a medida passar de 5 s, a transação da exclusão ganha `statement_timeout` próprio de 60 s, como exceção à D42.
51. **Faixa sem conexão:** uma só, na raiz, com o texto "Sem conexão. Ações que precisam de internet ficam indisponíveis."

## 2026-11-13 — Visual V2 (redesign)

O dono pediu o visual V2 do arquivo `Trampo Já — Redesign.html` em todas as telas, inclusive as que ainda não existem. Referências extraídas em `docs/produto/design/v2/`. Decisões tomadas na abertura (plano e spec ainda a aprovar):

52. **Fontes:** Bricolage Grotesque (títulos) e Figtree (texto e interface), do Google Fonts, empacotadas no app. Substitui a fonte do sistema da D14.
53. **Ícones:** Feather (`@expo/vector-icons`), equivalente ao Lucide do redesign, traço 2 px. Substitui o Ionicons da D14.
54. **Dois modos de navegação:** freela (Início, Meus trampos, Conversas e Perfil) e contratante (Início, Demandas, Buscar, Mensagens e Perfil). A conta continua única e faz as duas coisas. A troca de modo fica no Perfil.
55. **Avaliações e equipe favorita** entram no planejamento: o arquiteto planeja API e app, e a implementação espera a aprovação do plano. Revê o "fora do escopo" do brief do MVP só para esses dois itens. Pagamento dentro do app continua fora: o redesign mostra ganhos e faturamento, mas esses blocos não entram.
56. **Telas novas só no app**, já no V2: Candidatura enviada, Dicas & minicursos (conteúdo estático), Início do contratante e Perfil da empresa.

Aprovados pelo dono em 2026-11-13 o plano `docs/produto/planos/visual-v2.md` (ADR-009 fontes, ADR-010 modo, ADR-011 avaliações) e a spec `docs/produto/specs/visual-v2.md`, entregas V2a e V2b, com as recomendações:

57. **Fora do V2:** recuperação de senha (o link "Esqueceu sua senha?" sai), horário/experiência/quantidade no trampo, contagem de mensagens não lidas e a lista de pendentes com "Recusar" no Início do contratante.
58. **Nomes:** "demanda" no modo contratante e "trampo" no modo freela, para o mesmo anúncio. Troca de modo por cartão com interruptor no Perfil. Aba ativa com pílula e cor (Feather não tem ícone preenchido). A exportação continua no formato v1, com os campos novos.
59. **Avaliações:** imutáveis e sem prazo depois do encerramento; excluir a conta apaga as avaliações que ela deu; destaques do contratante: pagamento em dia, ambiente organizado, instruções claras, respeitoso e pontual.
60. **Dicas & minicursos:** a equipe escreve 7 conteúdos curtos marcados como rascunho, para o dono revisar.

Decididos pelo dono em 2026-11-13, na revisão da trilha da API da V2b:

61. **Favorito que já existe:** `PUT /favoritos/:contaId` responde 204 quando o favorito já está gravado, mesmo que o vínculo tenha sumido (por exemplo, o trampo que ligava as duas contas foi excluído). O vínculo só é exigido para gravar um favorito novo. A idempotência do CA92 vence.
62. **Favoritos na exportação:** saem como `[{contaId, criadoEm}]`, no mesmo formato do `GET /favoritos`, e não só os ids. A data é dado da própria conta.

Decididos pelo dono em 2026-11-13, na revisão do app da V2a:

63. **Início do freela como no quadro 04:** saem os atalhos "Publicar trampo" e "Ofertar serviço" e a seção de serviços, cujo "Ver todos" trocava o modo para contratante sem aviso. Publicar fica no "+" do contratante; ofertar serviço, em Perfil › Meus serviços.
64. **Cartão de demanda (quadro 14) na V2a:** a aba Demandas ganha o cartão próprio, com "Ver candidatos" (ou "Editar" sem candidatos) e "Criada em". A pilha de avatares fica para quando houver dado na API.
65. **Remoção a pedido do titular:** o roteiro apaga só o comentário (`comentario = null`) e mantém a nota e os destaques; a média de ninguém muda. Remover a avaliação inteira continua possível, como exceção decidida caso a caso.
66. **Gradiente da V2:** 135°, de `azul.600` a `roxo.600` (tons da escala nova que passam no contraste com texto branco). Substitui o gradiente de 90° de 2026-10-20 nos componentes do app; `#1A7FF6` e `#AF6FF1` continuam as cores-base da marca.

Decidido pelo lead com o designer, dentro da spec:

- **Contexto no chat:** "Sobre: {título}" (`conversas.contexto`), e não "Candidato a {título}", que no chat do freela rotularia o contratante como candidato e não é neutro.

Decididos pelo lead e pelo dono em 2026-11-13, na rodada 1 da revisão do app da V2b:

67. **Id da própria conta no app (desvio do ADR-003):** a API não devolve o id da conta da sessão, então a nota própria usa o `freelancerId` de `/candidaturas/minhas` (Perfil do freela) e o `autorId` de `/trampos/meus` (Perfil da empresa). Sem item na lista, não há id, pedido de resumo nem linha "Avaliações recebidas".
68. **"Recontratar"** (equipe favorita no Início do contratante) abre a conversa com a pessoa. Se a API recusar por falta de vínculo, o aviso diz o motivo e não navega.
69. **Aviso `avaliacao_enviada_sem_favorito`:** se a avaliação foi enviada e só o favorito falhou, a tela de origem diz "Avaliação enviada, mas não foi possível favoritar. Você pode favoritar no perfil.", para ninguém reenviar a avaliação.
70. **Trampo encerrado sem candidatura aceita (R1):** a lista ainda oferece "Avaliar" (o app não sabe, sem campo novo na API, se alguma candidatura foi aceita). A tela Avaliar mostra "Esta demanda foi encerrada sem profissional contratado." com Voltar, em vez de "não encontrado". Esconder o botão exigiria um campo novo na API e fica fora.
71. **Favoritar só no modo contratante (R4):** o interruptor "Favoritar" do perfil público só aparece no modo contratante e no perfil de outra pessoa (o autor que abre o próprio perfil pelo serviço não o vê; enquanto a lista dos meus serviços não chega, ou se ela falha, o perfil aberto pelo serviço também abre sem o interruptor, R12). O 404 do `PUT /favoritos` (sem vínculo) diz "Só dá para favoritar quem já trabalhou ou conversou com você.". Na tela Avaliar, quem já está na equipe começa com o interruptor ligado e não manda outro `PUT`; desligá-lo ali não tira a pessoa da equipe (isso é no perfil).
72. **Equipe no Início (R2):** o Início do contratante mostra as 20 pessoas favoritadas mais recentemente. Limita os pedidos de perfil (um por pessoa) e de resumos; a API segue com o teto de 200 favoritos. Uma tela com a equipe inteira fica para depois, se o dono quiser.

Decididos pelo lead em 2026-11-13, nos achados da etapa 12 (roteiro manual no emulador Android):

73. **Destaque "Suas candidaturas" no Início do freela (F1):** "{n} em análise" com candidaturas pendentes; com candidaturas, mas nenhuma pendente, "Nenhuma candidatura em análise" (o mesmo texto do vazio de Meus trampos › Em análise); "Você ainda não se candidatou" só para quem não tem nenhuma. A conta usa `/candidaturas/minhas`, já em cache, sem pedido novo.
74. **Largura das abas da barra inferior (F4):** cada aba parte da largura natural do rótulo e a sobra da barra é dividida igualmente (as pílulas têm larguras diferentes de propósito). Assim nenhum rótulo corta em 360 dp com fonte 1,0 nem em 411 dp com fonte 1,3, nos dois modos. O rótulo fica em uma linha, e as reticências são o último recurso, só quando nem assim cabe (por exemplo, o contratante em 360 dp com fonte 1,3): a barra mantém a altura fixa de 72, e uma segunda linha seria cortada. No código, o item usa `flex: 0` com `flexGrow: 1`, `flexShrink: 1` e `flexBasis: 'auto'`, porque o `flex: 1` que o bottom-tabs põe em cada item força base 0 no Yoga. Com o item centralizado (`alignSelf: 'center'`), a pílula tem a altura do conteúdo (52 com fonte 1,0), nunca menos de 48.

## 2026-11-14 — App no Expo SDK 58

75. **Versão do Expo (substitui a D16):** o app sobe para o Expo SDK 58 (RN 0.88.1, React 19.3.0, Jest 30), porque o Expo Go da loja passou a abrir só o 58 (plano `docs/produto/planos/sdk-58.md`). Versões continuam exatas; `engines.node` da raiz vai para `>=22.13`, exigência do SDK 58 (aprovado pelo dono). `File.write` ficou assíncrono no `expo-file-system` 58, então o marcador de instalação (S2) e o arquivo da exportação usam `File.writeSync`, com o mesmo comportamento. A perda de sessão passa a usar o `redirectTo` do `Stack.Protected`; o `navigate('/entrar')` só fica para as rotas fora dos grupos (documentos legais) e só na transição para "sem sessão". O `2g`, que entra com o `@expo/cli` 58, é um registro local de eventos do CLI, sem rede, e não telemetria.

## 2026-11-19 — Login com Google

O dono pediu login com conta Google no app (até aqui fora do escopo, `docs/produto/briefs/mvp-trampo-ja.md:58`) e mandou seguir direto para a implementação. Plano `docs/produto/planos/login-google.md` (ADR-012, CA99 a CA110) e spec `docs/produto/specs/login-google.md`. O lead adotou as recomendações do arquiteto, confirmadas pelo dono em 2026-11-19 (D76 a D90, inclusive o identificador `br.com.trampoja.app` da D83):

76. **Biblioteca do app:** `@react-native-google-signin/google-signin` 17.0.0 com `expo-dev-client` 58.0.21, atrás da porta `LoginGoogle`. O Google só funciona em development build; no Expo Go o botão não aparece e o resto do app segue igual.
77. **Verificação na API:** `jose` 6.2.18 (JWKS do Google com cache), atrás da porta `VerificadorDeTokenGoogle`.
78. **Sem vínculo automático:** se o e-mail do Google já é de uma conta, a API responde 409 `email_em_uso` e o app pede para entrar com e-mail e senha. Vincular pelo e-mail permitiria o pré-sequestro de conta, porque o cadastro não confirma o e-mail. Saem da spec a política A (toast de vínculo) e a tela "Vincular conta" (política B).
79. **Primeira entrada:** tela de confirmação com o texto do aceite (D27), sem caixa de seleção e sem registro na API; idade mínima pelos termos (D28). O texto do cadastro com senha não muda.
80. **Excluir e exportar conta Google:** novo ID token de até 10 min, do mesmo `sub`, escolhido pelo método da sessão (`trampoja.metodo` no secure-store). Uma conta tem um único método, então não há tela com os dois meios.
81. **Conta Google sem senha** e sem "definir senha" nesta entrega. A troca de e-mail no Google não atualiza `contas.email` (a conta é achada pelo `sub`).
82. **Development build:** `expo run:android` local para testar o Google; EAS só se o dono preferir.
83. **Identificadores da loja:** `android.package` e `ios.bundleIdentifier` = `br.com.trampoja.app` (sugestão; o dono confirma antes de publicar, porque o valor é permanente na loja).
84. **iOS:** o Google entra no iOS só junto com o Sign in with Apple (regra 4.8 da App Store), em plano próprio. Até lá o build iOS sai sem `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, e o botão some.
85. **Botão do Google:** segue a diretriz de marca do Google (fundo branco, borda `#747775`, texto `#1F1F1F`, "G" oficial), mas com a fonte Figtree 600 do app no lugar da Google Sans.

Decididos pelo lead em 2026-11-19, na revisão do login com Google (rodadas 1 e 2):

86. **`pnpm --filter mobile start` usa `expo start --go` (R1):** com o `expo-dev-client` instalado, o `expo start` puro abriria o development build. O `start:dev-client` serve o bundle ao development build.
87. **"Falta pouco!" sem rota própria:** a tela é desenhada no contêiner da tela de origem, para o ID token não virar parâmetro de rota (CA104). O voltar do sistema, o gesto do iOS e o `router.back()` cancelam e voltam à tela de origem, com o foco no "Continuar com Google" (R2, D1, D2, Q1). Durante "Criando conta…", o voltar é ignorado.
88. **Conta excluída no meio da entrada com Google (R4):** responde 401 `token_google_invalido`, não 500.
89. **Textos legais na versão 2026-11-19 (rascunho, a revisar por profissional):** a política diz que o Google envia e-mail, identificador, nome e foto e que o app guarda só o e-mail e o identificador; diz também que exportar e excluir pedem a confirmação com o Google, que a exclusão apaga o vínculo e que o acesso continua listado na conta Google até a pessoa removê-lo. Os termos citam o Google no sigilo do acesso e na exclusão.
90. **Client Web do Google sem "Authorized JavaScript origins" nem redirect URIs (S1):** sem `nonce`, é o que impede um site de obter um ID token com o mesmo `aud`. Nenhum development build aponta para a API de produção.

## 2026-11-25 — Vistoria de segurança pré-release

O dono pediu uma vistoria de segurança com a equipe, com pesquisa dos protocolos que fazem sentido para o projeto, aplicação das correções, commit e push. Plano e achados em `docs/produto/planos/vistoria-seguranca.md` (protocolos: OWASP ASVS 5.0, API Security Top 10 2023, MASVS 2.x, Top 10 2025 A03, LGPD e Res. CD/ANPD 2/2022 e 15/2024). Decididos pelo lead na vistoria:

91. **Senha comum recusada no cadastro** (ASVS 6.2.4): lista embutida (SecLists 10k com 8 ou mais caracteres, senhas comuns no Brasil e termos do produto), sem serviço externo. Login e reautenticação não conferem a lista, para não trancar contas antigas. A conferência contra senhas vazadas (HIBP) fica para decisão do dono, porque traria um serviço externo.
92. **Texto livre sem controles, bidi e invisíveis** (contra personificação e "R$ 05" no lugar de "R$ 50"): régua estrita para campo de uma linha (o ZWJ só passa entre dois emojis, para profissões como 👨‍🔧 e bandeiras como 🏳️‍🌈 continuarem valendo em nome e título) e branda para texto longo (aceita quebra de linha e emoji composto); gravação em NFC. Migração `0011` com CHECKs de tamanho iguais ao domínio em `trampos`, `candidaturas` e `servicos`, e índices por autor e por freelancer.
93. **Servidor HTTP com tempos e corpo limitados:** requisição em 30 s, cabeçalhos em 15 s, socket ocioso em 60 s, 4096 conexões e corpo de até 64 KiB (antes 1 MiB). Toda resposta leva `no-store`, `nosniff`, CSP `default-src 'none'`, `no-referrer` e CORP; HSTS no terminador TLS. URL malformada não ecoa o caminho.
94. **Limite por conta antes do schema:** o pedido recusado pelo schema passa a gastar o contador da D29.
95. **Miniatura nos recentes desligada no Android 13+, sem `FLAG_SECURE`:** quem combina um trampo costuma querer printar a conversa, então o print continua liberado. Permissões herdadas que o app não usa (`SYSTEM_ALERT_WINDOW`, armazenamento externo, biometria) saem do release.
96. **`build:producao` trava com textos legais em rascunho ou com marcadores.** O release depende de o dono preencher controlador, CPF/CNPJ, canal do titular, hospedagem, prazos e foro, e da revisão jurídica (D28).
97. **Cadeia de suprimentos:** CI no GitHub Actions (typecheck, lint, testes, integração, audit de produção e gitleaks; actions fixadas por SHA; `permissions: contents: read`), Dependabot semanal com espera de 3 dias, `minimumReleaseAge` de 3 dias no pnpm e overrides de `node-forge` (≥ 1.4.3) e `fast-uri` corrigidos. `SECURITY.md`, roteiro de resposta a incidentes e registro das operações de tratamento (ROPA) em `docs/seguranca/`, com marcadores para os dados do dono.

Pendentes que dependem do dono ou de plano próprio (detalhe no plano): bloqueio e denúncia entre usuários (S-B1, MÉDIA, exigência das lojas para conteúdo de usuário); destino e guarda de logs (6 meses, Marco Civil) e de backups, sem ressuscitar contas excluídas (S-D4, MÉDIA); troca de senha e "sair de todos os aparelhos" (S-A5); paginação das listas restantes e teto de candidaturas (S-B4); avaliação inflada por par combinado (S-B6); pipeline e assinatura do release nativo (S-C4).
