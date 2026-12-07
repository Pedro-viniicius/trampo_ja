# Política de segurança — Trampo Já

> **RASCUNHO.** Os trechos entre colchetes, como [E-MAIL DE SEGURANÇA], são dados do responsável pelo app e precisam ser preenchidos antes da publicação nas lojas. As regras de teste de boa-fé devem passar pela revisão jurídica.

## Como relatar uma vulnerabilidade

Escreva para **[E-MAIL DE SEGURANÇA]**.

**Não abra issue, pull request nem discussão pública** sobre a vulnerabilidade, e não a comente em rede social, antes de a correção sair. Se o repositório estiver no GitHub com o relato privado de vulnerabilidades ligado (aba Security, "Report a vulnerability"), esse canal também serve.

Inclua, se puder:

- o que é afetado (API, app Android, app iOS ou este repositório) e a versão do app ou o commit;
- os passos para reproduzir e o impacto que você enxerga;
- as contas de teste que você usou (o id da conta, nunca a senha).

Não mande dados pessoais de outras pessoas no relato. Se você viu algum por acidente, diga só que viu e de que tipo (por exemplo, "e-mail de outra conta"), sem copiar o conteúdo.

## Prazos

| Etapa | Prazo |
|---|---|
| Confirmação de recebimento | até 3 dias úteis |
| Avaliação inicial (se é vulnerabilidade, severidade e próximo passo) | até 10 dias úteis do recebimento |
| Correção | conforme a severidade; avisamos você quando sair |

Se a vulnerabilidade tiver exposto dados pessoais, seguimos também o plano de resposta a incidentes (`docs/seguranca/resposta-a-incidentes.md`), que tem prazos próprios de comunicação à ANPD e às pessoas afetadas.

Pedimos que a divulgação pública espere a correção, combinada com você. Se você quiser, damos o crédito pelo achado na nota da correção.

## Regras para testes de boa-fé

Quem testa seguindo estas regras e relata pelo canal acima age de boa-fé, e não tomaremos medida contra essa pessoa por causa do teste. [CONFIRMAR NA REVISÃO JURÍDICA o alcance desta garantia.]

- Use só contas suas, criadas para o teste. Não acesse, altere nem apague dados de outras pessoas. Se conseguir acesso a um dado alheio, pare, não guarde cópia e relate.
- Não faça teste de carga, negação de serviço, envio em massa (cadastros, mensagens, candidaturas) nem nada que piore o serviço para os outros. O rate limit não é vulnerabilidade a provar na força.
- Não use engenharia social, phishing nem acesso físico, e não ataque a infraestrutura da hospedagem, do Google ou das lojas.
- Não publique conteúdo ofensivo ou ilegal em anúncios, perfis ou mensagens para testar.
- Apague as contas de teste no fim (Perfil, Conta e privacidade, Excluir conta).

## Escopo

Dentro:

- a API (`apps/api`) no endereço de produção [ENDEREÇO DA API];
- o app Trampo Já publicado nas lojas (`br.com.trampoja.app`) e o código em `apps/mobile`;
- este repositório: segredos versionados, dependências vulneráveis, CI.

Fora:

- serviços de terceiros (Google, lojas, hospedagem [ENDEREÇO DE HOSPEDAGEM]): relate ao dono do serviço;
- achado que exige aparelho com root ou jailbreak, ou acesso físico ao aparelho desbloqueado;
- falta de cabeçalho ou boa prática sem impacto demonstrado;
- self-XSS e problemas que só afetam a própria conta de quem testa;
- versões antigas do app que não são mais suportadas (abaixo).

## Versões suportadas

| Versão | Recebe correção de segurança |
|---|---|
| a versão mais recente nas lojas e a API em produção | sim |
| versões anteriores do app | não: a correção sai numa versão nova, e pedimos para atualizar |
| branch `main` deste repositório | sim |

O app ainda não foi publicado; até lá, vale só a `main`.

## O que já fazemos

Resumo para quem relata (detalhes em `README.md`, seção "Dados pessoais (LGPD) e logs"): senha só como hash scrypt; token de sessão de 256 bits, guardado no servidor só como SHA-256 e no aparelho só no armazenamento seguro do sistema; sessão de 30 dias; login com Google verificado no servidor (assinatura, emissor, público, validade e e-mail verificado); limites de tentativas por IP, por e-mail e IP e por conta; logs sem dado pessoal; HTTPS obrigatório no build de produção do app; CI com busca de segredos e auditoria de dependências.
