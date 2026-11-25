# Plano de resposta a incidentes de segurança — Trampo Já

> **RASCUNHO — sujeito a revisão jurídica.** Não é aconselhamento jurídico. Os trechos entre colchetes, como [NOME DO CONTROLADOR], [E-MAIL DE SEGURANÇA] e [LOCAL DO REGISTRO DE INCIDENTES], são dados do responsável pelo app. A revisão jurídica deve confirmar em especial o enquadramento como agente de pequeno porte e os prazos. Versão 2026-11-25.

Base: LGPD (Lei 13.709/2018), arts. 46 a 48; Resolução CD/ANPD 15/2024 (Regulamento de Comunicação de Incidente de Segurança); Resolução CD/ANPD 2/2022 (agentes de tratamento de pequeno porte).

## Papéis

Num time pequeno a mesma pessoa pode ter mais de um papel, mas cada papel tem um nome escrito aqui antes do lançamento.

| Papel | Quem | O que faz |
|---|---|---|
| Responsável pelo incidente | [NOME DO CONTROLADOR] | abre e encerra o registro, decide se comunica e assina as comunicações |
| Técnico | [RESPONSÁVEL TÉCNICO] | contém, preserva evidências, corrige e confirma a correção |
| Jurídico | [CONTATO JURÍDICO] | confirma se há risco ou dano relevante, revisa as comunicações à ANPD e às pessoas |
| Canal de entrada | [E-MAIL DE SEGURANÇA] e [E-MAIL DE CONTATO] | recebe relatos de pesquisadores (`SECURITY.md`) e de usuários |

Como agente de pequeno porte, o controlador pode não indicar encarregado (Res. CD/ANPD 2/2022), mas precisa manter um canal de comunicação com os titulares: [E-MAIL DE CONTATO]. [CONFIRMAR o enquadramento como agente de pequeno porte.]

## O que é incidente

Incidente de segurança é qualquer evento, confirmado ou com suspeita fundada, que comprometa a confidencialidade, a integridade, a disponibilidade ou a autenticidade de dados pessoais. Exemplos neste projeto:

- acesso ao banco por quem não devia (vazamento ou suspeita de vazamento da `DATABASE_URL`, backup exposto);
- falha de controle de acesso na API que mostre dado de outra conta (perfil, candidatura, mensagem, exportação);
- token de sessão, senha ou dado pessoal aparecendo em log, em mensagem de erro ou em arquivo versionado;
- dependência comprometida instalada no build da API ou do app (cadeia de suprimentos);
- chave de assinatura do app, credencial da loja ou do Google Cloud exposta;
- perda de dados sem backup que permita recuperar (disponibilidade).

Não é incidente com dado pessoal (mas pode ser incidente de segurança, que também se registra): ataque barrado pelo rate limit, varredura sem acesso, queda sem perda de dados.

## Prazos

Os prazos correm do momento em que o controlador fica sabendo que o incidente afetou dados pessoais.

| O quê | Prazo | Base |
|---|---|---|
| Comunicar à ANPD o incidente que possa causar risco ou dano relevante | 3 dias úteis | Res. CD/ANPD 15/2024, art. 6º |
| Comunicar às pessoas afetadas (titulares) | 3 dias úteis | Res. CD/ANPD 15/2024, art. 9º |
| Completar as informações à ANPD | 20 dias úteis da comunicação | Res. CD/ANPD 15/2024, art. 6º |
| Guardar o registro do incidente (mesmo sem comunicação) | no mínimo 5 anos | Res. CD/ANPD 15/2024, art. 10 |

Agente de pequeno porte tem os prazos de comunicação em dobro (6 dias úteis), **exceto** quando houver potencial comprometimento à integridade física ou moral dos titulares ou à segurança nacional (Res. CD/ANPD 2/2022). Na dúvida, use o prazo simples.

## Passo a passo

### 1. Abrir o registro

Assim que houver suspeita, abra um registro no modelo do fim deste documento em [LOCAL DO REGISTRO DE INCIDENTES] (fora deste repositório, com acesso só dos papéis acima). Anote a data e a hora em que o incidente foi conhecido: é dela que contam os prazos.

### 2. Conter

Escolha só o que o incidente pede e anote no registro o que foi feito, quando e por quem.

- **Revogar sessões.** Todas as contas saem e precisam entrar de novo; o app trata o 401 como sessão expirada:

  ```sql
  delete from sessoes;
  ```

  Só uma conta: `delete from sessoes where conta_id = :'conta';`. A tabela guarda só o SHA-256 do token, então um vazamento do banco não entrega os tokens, mas revogar corta qualquer sessão aberta por quem invadiu.
- **Trocar a senha do banco.** Mude a senha do usuário do banco (no `psql`, `\password [USUÁRIO DO BANCO]`, para a senha não ir ao histórico), atualize a `DATABASE_URL` no ambiente da hospedagem e reinicie a API. Fora da máquina local a URL exige `sslmode=verify-full`.
- **Desligar o login com Google.** Deixe `GOOGLE_CLIENT_IDS` vazio e reinicie: `POST /sessoes/google` e a confirmação por Google respondem 503 `google_nao_configurado`, e o login com senha segue. Use quando o problema estiver na verificação do ID token ou na configuração OAuth.
- **Travar o lockfile.** Com suspeita de dependência comprometida: não rode `pnpm install` sem `--frozen-lockfile`, não faça merge de PR do Dependabot, volte o `pnpm-lock.yaml` ao último commit bom e, se preciso, fixe a versão boa em `overrides` no `pnpm-workspace.yaml`. Considere comprometida qualquer máquina ou build que instalou a versão ruim e troque os segredos que estavam nela.
- **Chave ou credencial exposta.** Revogue e gere de novo no serviço de origem (loja, Google Cloud, hospedagem). Apagar o arquivo do repositório não basta: o histórico continua com ele.
- **Tirar do ar.** Se não houver contenção melhor, pare a API. Os dados ficam no banco; o app mostra erro de rede.

### 3. Preservar evidências

Antes de corrigir, guarde o que mostra o que aconteceu, sem copiar dado pessoal para o registro:

- os logs da API do período (IP, data e hora, método, modelo da rota, status; não trazem e-mail nem `contaId`), copiados do destino de logs [DESTINO DOS LOGS] para [LOCAL DO REGISTRO DE INCIDENTES];
- o commit em produção, o `pnpm-lock.yaml` e os logs do CI dos builds envolvidos;
- um backup do banco feito antes da correção, se a investigação precisar, guardado com o mesmo cuidado do banco e apagado no fim;
- capturas de configuração (variáveis de ambiente pelo nome, nunca pelo valor).

### 4. Avaliar o risco

Pela Res. CD/ANPD 15/2024, art. 5º, o incidente pode causar risco ou dano relevante quando puder afetar significativamente interesses e direitos fundamentais dos titulares **e** envolver ao menos um destes:

- dados pessoais sensíveis;
- dados de crianças, adolescentes ou idosos;
- dados financeiros;
- dados de autenticação em sistemas;
- dados protegidos por sigilo legal, judicial ou profissional;
- dados em larga escala.

Neste app, pesam em especial: `contas.email` com `senha_hash` (dado de autenticação, mesmo com scrypt), `identidades_externas.sub`, mensagens e textos livres (podem trazer dado sensível que a pessoa digitou) e a escala (quantas contas). Anote no registro a avaliação e a conclusão, inclusive quando a conclusão for não comunicar.

### 5. Comunicar

- **ANPD:** pelo formulário de Comunicação de Incidente de Segurança (CIS) no site da ANPD (gov.br/anpd), no prazo acima. Se faltar informação, comunique o que já se sabe e complete depois, no prazo de complemento.
- **Titulares:** por e-mail para as contas afetadas (o e-mail de `contas`) e, se não der para saber quem foi afetado, por aviso no app ou no site. Em linguagem simples: o que aconteceu, quais dados, os riscos, o que já foi feito, o que a pessoa pode fazer (por exemplo, trocar a senha onde usou a mesma) e o contato [E-MAIL DE CONTATO].
- Guarde no registro a cópia das comunicações e o protocolo da ANPD.

### 6. Corrigir

A correção segue o fluxo padrão do projeto (`CLAUDE.md`): bug reproduzido por teste, correção, revisão e, por ser área sensível, revisão de segurança. Depois do deploy, confirme que a causa foi fechada e que a contenção pode ser desfeita (por exemplo, religar o Google).

### 7. Encerrar

Feche o registro com: causa, o que foi corrigido, o que muda no processo (teste novo, regra nova, alerta) e a data. Guarde o registro por no mínimo 5 anos. Apague as cópias de evidência que tinham dado pessoal quando não forem mais necessárias, e anote a data.

## Modelo de registro

Sem conteúdo pessoal: nada de e-mail, nome, texto de mensagem ou token. Conte pessoas e descreva categorias de dados.

```text
Identificador: INC-AAAA-NN
Aberto em: AAAA-MM-DD HH:MM (horário de Brasília)
Conhecido em (dado pessoal afetado): AAAA-MM-DD HH:MM   <- início dos prazos
Quem detectou e como: (papel; relato externo, alerta, revisão...)
Descrição geral: (o que aconteceu, em poucas linhas)
Sistemas afetados: (API, banco, app, CI, dependência...)
Categorias de dados afetados: (ex.: e-mail e hash de senha; mensagens)
Número aproximado de titulares afetados:
Período do incidente: de ... a ...
Contenção: (o que foi feito, quando, por quem)
Evidências preservadas: (o quê e onde)
Avaliação de risco (Res. 15/2024, art. 5º): (critérios presentes e conclusão)
Comunicação à ANPD: (data, protocolo) ou motivo de não comunicar
Comunicação aos titulares: (data, meio, texto anexo) ou motivo de não comunicar
Complemento à ANPD: (data) ou "não se aplica"
Medidas de correção e de mitigação:
Causa:
Mudanças no processo:
Encerrado em: AAAA-MM-DD
Guardar até: AAAA-MM-DD (5 anos depois do registro, no mínimo)
```
