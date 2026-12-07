# Especificação de UI/UX: Login com Google

Plano técnico: `docs/produto/planos/login-google.md` (ADR-012, CA99 a CA110). Decisões: D76 a D85 em `docs/produto/decisoes.md` (e D25 a D28 exclusão, exportação, aceite e idade; D43 impressão da conta; D57 sem recuperação de senha; D74 fonte 1,3 em 360 dp). Base visual: `docs/produto/specs/visual-v2.md` (quadros 02 e 03).
Revisão de 2026-11-19: alinhada ao plano. Saíram o vínculo automático e a tela "Vincular conta" (D78), a tela com senha e Google juntos (D80) e a frase de idade no aceite (D79).

## Objetivo e usuário

Freelancers e contratantes no celular, com pressa e conexão instável (`docs/produto/visao.md`). Entrar com o Google tira o passo de inventar e lembrar senha, o que pesa porque o app não recupera senha (D57). Princípios: o caminho do Google é o mais curto (dois toques para quem volta, três para quem é novo); quem usa e-mail e senha não vê mudança; cancelar a escolha de conta nunca vira erro; excluir e exportar continuam pedindo confirmação de identidade, pelo mesmo método da conta.

## Fluxo

- **CA99, quem já tem conta Google:** Entrada, Entrar ou Cadastro → "Continuar com Google" → seletor de conta do sistema ("Aguardando o Google…") → "Entrando…" → Início (ou a rota de retorno da sessão expirada, CA50, se for a mesma conta). Cancelar o seletor: nada acontece.
- **CA100, primeira entrada:** botão → seletor → a API responde `aceite_obrigatorio` → tela **Falta pouco** (e-mail da conta Google, objetivo, aceite) → "Criar conta" → Editar perfil para completar, como no cadastro de hoje. "Cancelar", o voltar da tela ou o voltar do sistema (botão/gesto do Android) não criam conta e voltam à tela de origem (Entrada, Entrar ou Cadastro), com o que já foi digitado e o foco no "Continuar com Google".
- **CA102, e-mail já tem conta com senha:** sem vínculo (D78). A tela de origem mostra o erro `erros.email_com_senha` no aviso geral; a pessoa entra com e-mail e senha.
- **CA103, reautenticação:** Perfil › Conta e privacidade › Excluir minha conta ou Exportar meus dados. Cada conta tem um único método (D80): a conta com senha vê o campo Senha, como hoje; a conta Google vê o bloco **Confirmar com Google**, nunca os dois.
- **CA109, sair:** igual a hoje; o app não mantém a sessão do Google, então o seletor aparece de novo na próxima entrada.

## Layout (mobile e desktop)

Regras da V2: margem 24, coluna de até 560, alvo mínimo de 48, uma ação principal por tela. O botão do Google é branco com borda, nunca gradiente; a ação principal de cada tela não muda.

### Botão "Continuar com Google" (`BotaoDoGoogle`, novo)

Segue a diretriz de marca do Google (Sign in with Google branding guidelines, consultada em 2026-11-19), com uma exceção decidida na D85: a fonte é a Figtree 600 do app (estilo `botao`, 16/20), no lugar da Google Sans.
- **Tema claro:** fundo `#FFFFFF`, borda de 1 px `#747775`, texto `#1F1F1F`; pressionado `#F2F2F2` (cor do tema neutro, também permitida). Sem sombra, sem gradiente, sem escala ao pressionar. Cores em `cores.google` (tokens).
- **"G" oficial:** multicolorido, 20 × 20 dp, à esquerda do texto, sempre sobre o branco do botão. PNG @1x/@2x/@3x em `apps/mobile/assets/google-g.png`, rasterizado do SVG oficial do pacote `signin-assets.zip` do Google, sem redesenho e sem `react-native-svg`. Nunca ícone Feather nem monocromático.
- **Forma:** pílula (`raio.pill`). Altura Grande 56 nas telas públicas e Médio 48 em Excluir e Exportar. Largura cheia. Conteúdo centralizado: 16 nas laterais e 12 entre o "G" e o texto. Com fonte grande, o texto quebra e o botão cresce, sem reticências.
- **Texto:** "Continuar com Google" nas telas públicas (serve para entrar e para criar conta); "Confirmar com Google" na reautenticação.

### Separador "ou use seu e-mail" (`SeparadorOu`, novo)
Linha `divisor` de 1 px dos dois lados e o texto `legenda` `textoSecundario` no centro. É lido pelo leitor de tela (as linhas não). Some junto com o botão.

### Entrada, Entrar e Cadastro
- **Entrada:** frase → **Continuar com Google** → separador → "Criar conta" (gradiente) → "Já tenho conta" → links legais.
- **Entrar (quadro 02):** ilustração e título → aviso de erro geral (os erros do Google aparecem aqui) → **Continuar com Google** → separador → E-mail, Senha → "Ainda não tem conta?". "Entrar" segue no rodapé fixo.
- **Cadastro (quadro 03):** título → aviso de erro → cartões de objetivo → **Continuar com Google** → separador → E-mail, Senha → privacidade → "Já tenho conta". O Google não espera o objetivo; se já houver escolha, a tela Falta pouco abre com ela marcada.

### Falta pouco (`ConcluirCadastroComGoogle`, tela nova)
Desenhada **dentro do contêiner** da tela de origem, no lugar dela, sem rota própria (o ID token fica só na memória do hook, CA104). `Formulario` com o título "Falta pouco!" no cabeçalho e o voltar (= Cancelar). O voltar do sistema também cancela e volta à tela de origem (o contêiner trata, D2 da revisão). Ao montar, o foco do leitor de tela vai ao título.
1. Aviso de erro geral, se houver.
2. "Você vai criar sua conta no Trampo Já com a conta do Google **{email}**." Sem e-mail: "…com a sua conta do Google."
3. Os cartões de objetivo do Cadastro (mesmo componente, `EscolhaDeObjetivo`), só quando o contêiner passa `onEscolherObjetivo`.
4. Aviso info de privacidade (`cadastro.privacidade`).
5. Rodapé fixo: o texto de aceite do cadastro (`cadastro.aceite`, D27/D79, sem caixa de seleção) com os links Termos e Política → "Criar conta" (gradiente, Grande; "Criando conta…") → `Motivo` quando desabilitado → "Cancelar" (texto).

### Excluir minha conta e Exportar meus dados
A prop `metodo` decide: `'senha'` (padrão) mantém a tela de hoje; `'google'` troca o campo Senha pelo bloco **`ConfirmacaoComGoogle`** (componente novo, num `Cartao`):
- **Pendente:** `h3` "Confirme que é você", "Escolha de novo a sua conta do Google para continuar." e o `BotaoDoGoogle` Médio "Confirmar com Google".
- **Aguardando:** o botão ocupado, "Aguardando o Google…".
- **Confirmado:** ícone `check-circle` em `sucesso` e "Confirmado com Google: {email}" (o texto carrega o sentido, não a cor). Sem botão.
- **Erro:** mensagem abaixo do botão, como erro de campo (`legenda` `erro`, ícone, live region), com o bloco em pendente.
- **Indisponível (CA106):** sem o botão; `Aviso` alerta `confirmacaoGoogle.indisponivel`.
- O botão principal ("Excluir minha conta" ou "Gerar e compartilhar") fica desabilitado até "confirmado", com o `Motivo` "Confirme com Google para continuar." (ou o motivo de indisponível). O diálogo final da exclusão não muda. Se a API recusar (`google_nao_confere`, CA103), o contêiner volta o bloco a pendente com o erro.
- Exportar, conta Google: a lista "O que vem no arquivo" ganha "O identificador da sua conta do Google." (CA104).

### Telas largas
Nada novo: botão e separador ocupam a largura da coluna.

## Componentes

| Componente | Existente ou novo | Onde fica |
|---|---|---|
| `BotaoDoGoogle` (`texto`, `onPress`, `tamanho`, `carregando`, `textoCarregando`, `desabilitado`, `accessibilityHint`) | novo; separado de `Botao` para as cores da marca do Google não virarem variante | `componentes/BotaoDoGoogle.tsx` |
| `SeparadorOu` (`texto`) | novo | `componentes/SeparadorOu.tsx` |
| `ConfirmacaoComGoogle` (`situacao`, `email`, `erro`, `disponivel`, `onConfirmar`) | novo | `componentes/ConfirmacaoComGoogle.tsx` |
| `AcessoComGoogle` (botão + separador + motivo, para as três telas públicas) | novo, interno das telas | `telas/AcessoComGoogle.tsx` |
| `EscolhaDeObjetivo`, `TextoDeAceite` | existentes, agora exportados do `Cadastro.tsx` | `telas/Cadastro.tsx` |
| `ConcluirCadastroComGoogle` | tela nova | `telas/ConcluirCadastroComGoogle.tsx` |
| Token `cores.google` (`fundo #FFFFFF`, `fundoPressionado #F2F2F2`, `borda #747775`, `texto #1F1F1F`) | novo; usado só pelo `BotaoDoGoogle` | `tema/tokens.ts` |

Props novas (todas opcionais; sem elas, a tela fica como hoje): ver "O que o dev precisa implementar".

## Estados

| Estado | Onde | O que a pessoa vê |
|---|---|---|
| Oculto: sem configuração, Expo Go, sem módulo nativo, iOS sem Apple (CA106, D84) | públicas | Sem botão e sem separador (`googleDisponivel` falso ou sem `onContinuarComGoogle`). |
| Normal | públicas | Botão branco "Continuar com Google". |
| Seletor aberto | botão | Ocupado "Aguardando o Google…", `busy`; o botão principal da tela fica inativo. |
| API respondendo | botão | Ocupado "Entrando…". |
| Envio por e-mail em andamento | botão | Desabilitado (sem motivo; é passageiro). |
| Sem conexão | públicas | Botão desabilitado + `Motivo` "Sem conexão. Conecte-se para entrar com Google." |
| Cancelado | todas | **Nenhuma mensagem**; o botão volta ao normal e o que foi digitado fica. |
| Primeira entrada (`aceite_obrigatorio`) | tela Falta pouco | Ver Layout. "Criar conta" inativo sem objetivo (se houver cartões) ou sem conexão, com motivo. |
| Erros do Google e da API | aviso geral (públicas e Falta pouco) ou erro do bloco (reautenticação) | Textos `erros.*` abaixo. Rede, 429 e 5xx usam as chaves que já existem. |
| Reautenticação | Excluir e Exportar | Pendente, aguardando, confirmado, erro e indisponível (ver Layout). |
| Fonte 1,3 em 360 dp | todas | O botão e o separador quebram o texto e crescem; a Falta pouco rola com o rodapé fixo (D74). |

## Textos da interface

Em `textos/pt-BR.ts`:

| Chave | Texto |
|---|---|
| `acessoGoogle.continuar` | Continuar com Google |
| `acessoGoogle.confirmar` | Confirmar com Google |
| `acessoGoogle.aguardando` | Aguardando o Google… |
| `acessoGoogle.entrando` | Entrando… |
| `acessoGoogle.dica` (hint) | Abre a escolha da sua conta do Google |
| `acessoGoogle.separador` | ou use seu e-mail |
| `acessoGoogle.semConexaoMotivo` | Sem conexão. Conecte-se para entrar com Google. |
| `concluirCadastroGoogle.titulo` | Falta pouco! |
| `concluirCadastroGoogle.antesDoEmail` + e-mail + "." | Você vai criar sua conta no Trampo Já com a conta do Google {email}. |
| `concluirCadastroGoogle.semEmail` | Você vai criar sua conta no Trampo Já com a sua conta do Google. |
| `concluirCadastroGoogle.criarConta` / `criando` / `cancelar` | Criar conta / Criando conta… / Cancelar |
| `concluirCadastroGoogle.semConexaoMotivo` | Sem conexão. Conecte-se para criar a conta. |
| aceite | `cadastro.aceite` (sem mudança, D79) |
| `confirmacaoGoogle.titulo` | Confirme que é você |
| `confirmacaoGoogle.texto` | Escolha de novo a sua conta do Google para continuar. |
| `confirmacaoGoogle.confirmado(email)` / `confirmadoSemEmail` | Confirmado com Google: {email} / Confirmado com Google. |
| `confirmacaoGoogle.motivo` | Confirme com Google para continuar. |
| `confirmacaoGoogle.indisponivel` | A confirmação com Google não está disponível neste aparelho agora. Tente de novo mais tarde. |
| `exportarDados.itemGoogle` | O identificador da sua conta do Google. |
| `erros.token_google_invalido` | Não foi possível confirmar sua conta do Google. Tente de novo. |
| `erros.email_nao_verificado` | O e-mail desta conta do Google ainda não foi confirmado. Confirme o e-mail no Google ou use outra conta. |
| `erros.email_com_senha` | Este e-mail já tem conta com senha. Entre com e-mail e senha. |
| `erros.google_nao_confere` | Não foi possível confirmar com esta conta do Google. Confirme de novo, com a conta com que você entra no app. |
| `erros.google_indisponivel` | O Google não respondeu agora. Tente de novo em instantes. |
| `erros.google_nao_configurado` | O acesso com Google está fora do ar no momento. Tente de novo mais tarde. |
| `erros.sem_play_services` | Entrar com Google precisa do Google Play, que este aparelho não tem. Use seu e-mail e senha. |

O dev mapeia os códigos da API para essas chaves (`email_em_uso` de `POST /sessoes/google` → `email_com_senha`). Cancelar não tem texto.

## Acessibilidade (WCAG 2.2 AA)

- **Rótulo falado:** o texto do botão, `accessibilityRole="button"`, hint `acessoGoogle.dica`. O "G" é decorativo (fora da árvore de acessibilidade), para não falar "Google" duas vezes. Ocupado: rótulo = texto de ocupado e `busy`. Desabilitado: `disabled` e `Motivo` em texto abaixo.
- **Contraste:** `#1F1F1F` sobre `#FFFFFF` 16,5:1 e sobre `#F2F2F2` 14,7:1; a borda `#747775` dá 4,5:1 sobre branco e 4,2:1 sobre `tinta.50` (mínimo de componente 3:1). Desabilitado (opacidade 0,5) fica isento. Foco: anel `estiloDeFoco`. Provado em `telas/login-google.test.tsx`.
- **Alvo:** 56 ou 48 de altura, largura cheia, 16 até o próximo controle. O separador não é tocável.
- **Ordem de foco:** a visual (Google → separador → campos → links → rodapé). Erro geral = `Aviso` `alert`; erro do bloco = live region `assertive`.
- **Foco ao trocar de estado (D1, D5 da revisão):**
  - "Falta pouco!" abre com o foco no título (`Formulario`/`Cabecalho` com `focarTituloAoMontar`).
  - Ao cancelar a "Falta pouco!", a tela de origem volta com o foco no "Continuar com Google" (`focarGoogleAoMontar`, que o contêiner passa só nesse retorno).
  - Bloco de reautenticação: confirmado, o foco vai ao texto "Confirmado com Google: {email}"; de volta a pendente com erro, ao botão "Confirmar com Google" (o erro abaixo dele é anunciado pela live region).
  - O foco usa `AccessibilityInfo.sendAccessibilityEvent(ref, 'focus')` (hook `useFocarQuando`) com 500 ms de espera (`ATRASO_DO_FOCO_MS`), porque no Android o foco imediato se perde durante a montagem e a animação da tela (D1).
- **Sem desafio cognitivo** (3.3.8): o seletor do sistema não exige memorizar nada.
- **Fonte 1,3 em 360 dp (D74):** largura útil 312; "Continuar com Google" com o "G" cabe numa linha (cerca de 230). Com fonte maior, quebra em duas linhas centralizadas, nunca com reticências; tudo rola.
- **Movimento:** o spinner fica com "reduzir movimento" (é estado); o botão não usa escala.

## O que o dev precisa implementar

Contêineres (etapa 12) ligam as props novas; nenhuma é obrigatória.
- **Entrada, Entrar, Cadastro:** `googleDisponivel?: boolean` (padrão `false`, oculta), `onContinuarComGoogle?: () => void`, `etapaDoGoogle?: 'ocioso' | 'aguardando' | 'entrando'` (padrão `'ocioso'`), `focarGoogleAoMontar?: boolean` (padrão `false`; `true` ao voltar de uma "Falta pouco!" cancelada). Em Entrada também `semConexao?: boolean` e `erroGeral?: string` (os erros do Google; Entrar e Cadastro usam `erros.geral`).
- **`ConcluirCadastroComGoogle`:** `email?: string | null`, `criando: boolean`, `erro?: string`, `semConexao?: boolean`, `onCriarConta`, `onCancelar`, `onTermos`, `onPolitica`, `objetivo?: ModoDoApp | null`, `onEscolherObjetivo?`. Sem rota: o contêiner de Entrada, Entrar ou Cadastro a desenha no lugar da própria tela.
- **ExcluirConta, ExportarDados:** `metodo?: 'senha' | 'google'` (padrão `'senha'`), `googleDisponivel?: boolean` (padrão `false`), `confirmacaoGoogle?: 'pendente' | 'aguardando' | 'confirmado'` (padrão `'pendente'`), `emailDoGoogle?: string | null`, `erroDoGoogle?: string`, `onConfirmarComGoogle?: () => void`. Com `metodo: 'google'`, `senha`/`onMudarSenha`/`erroDaSenha` são ignorados.
- Mapear os códigos para as chaves `erros.*` acima; cancelado → nada; a pré-seleção do objetivo vinda do Cadastro.

## Arquivos de apresentação afetados

Novos: `componentes/{BotaoDoGoogle,SeparadorOu,ConfirmacaoComGoogle}.tsx`, `telas/{AcessoComGoogle,ConcluirCadastroComGoogle}.tsx`, `telas/login-google.test.tsx`, `assets/google-g.png` (@2x, @3x).
Alterados: `tema/tokens.ts`, `telas/{Entrada,Entrar,Cadastro,ExcluirConta,ExportarDados,tipos,index,base}.ts(x)`, `componentes/{index,Cabecalho,utilitarios}.ts(x)` (foco ao montar, opcional), `textos/pt-BR.ts`.
Legal (dono, fora do código): política e termos passam a citar o login com Google (e-mail e identificador recebidos).

## Perguntas em aberto

- **P1 (dono, depois) Gerenciar formas de entrar** (definir senha numa conta Google, vincular dentro da conta logada): fora desta entrega (D78, D81).
