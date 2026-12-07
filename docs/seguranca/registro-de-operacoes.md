# Registro das operações de tratamento de dados pessoais — Trampo Já

> **RASCUNHO — sujeito a revisão jurídica.** Não é aconselhamento jurídico. Os trechos entre colchetes, como [NOME DO CONTROLADOR], [PRAZO DOS REGISTROS DE ACESSO] e [PRAZO DE CÓPIAS DE SEGURANÇA], são dados do responsável pelo app. A revisão jurídica deve confirmar em especial as bases legais e o enquadramento como agente de pequeno porte. Versão 2026-11-25.

Registro exigido pela LGPD, art. 37, no formato simplificado permitido ao agente de tratamento de pequeno porte (Res. CD/ANPD 2/2022, art. 9º). Uma linha por operação. Tabelas conferidas nas migrações de `apps/api/migracoes/` (0001 a 0010). Atualize este registro na mesma mudança que criar tabela, coluna com dado pessoal, log ou integração nova (ver "Docs que acompanham a mudança" no `CLAUDE.md`).

## Identificação

| Item | Valor |
|---|---|
| Controlador | [NOME DO CONTROLADOR], CPF/CNPJ [CPF/CNPJ] |
| Canal com os titulares | [E-MAIL DE CONTATO] |
| Encarregado | dispensado como agente de pequeno porte (Res. CD/ANPD 2/2022), mantido o canal acima [CONFIRMAR] |
| Hospedagem da API e do banco (operador) | [ENDEREÇO DE HOSPEDAGEM] |
| Destino e guarda dos logs | [DESTINO DOS LOGS] |
| Cópias de segurança | [ONDE E COMO SÃO FEITAS AS CÓPIAS DE SEGURANÇA] |
| Transferência internacional | depende da hospedagem [CONFIRMAR]; o login com Google é feito pela pessoa direto com o Google |
| Titulares | pessoas maiores de 18 anos com conta no app (freelancers e contratantes) |

Regras que valem para todas as linhas: sem venda nem repasse de dados, sem publicidade, sem telemetria, sem decisão automatizada; quem não tem conta não vê nada; dado pessoal nunca vai para log nem para mensagem de erro (`apps/api/src/compartilhado/http/logger.ts`, `CHAVES_SENSIVEIS`); a comunicação usa HTTPS; o banco fora da máquina local exige `sslmode=verify-full`. "Exclusão da conta" é a exclusão imediata pela porta `DadosDaConta` (ADR-005), numa transação.

## Operações

| Operação | Dados (onde) | Finalidade | Base legal (LGPD) | Quem acessa | Retenção | Medidas |
|---|---|---|---|---|---|---|
| Conta e senha | `contas`: id, `email`, `senha_hash`, `criada_em` | criar a conta e autenticar | execução de contrato (art. 7º, V) | o titular (exportação); o e-mail nunca aparece para outras pessoas; [RESPONSÁVEL TÉCNICO] pelo banco | enquanto a conta existir; apagada na exclusão da conta | senha só como hash scrypt (N=2^17, r=8, p=1); conta Google sem senha (`senha_hash` nulo); e-mail redigido no log |
| Login com Google | `identidades_externas`: `conta_id`, `provedor`, `sub`, `criada_em`; e-mail do ID token vai para `contas.email` | entrar com a conta Google e reconhecê-la nas próximas entradas | execução de contrato (art. 7º, V) | o titular (exportação traz o `sub`); o Google sabe do acesso | enquanto a conta existir; apagada na exclusão da conta | ID token verificado no servidor (RS256, `iss`, `aud`, `exp`, `email_verified`) e nunca guardado; nome e foto do Google descartados; `sub` redigido no log |
| Sessões | `sessoes`: `token_hash`, `conta_id`, `criada_em`, `expira_em` | manter a pessoa logada em cada aparelho | execução de contrato (art. 7º, V) | ninguém lê o token: o servidor guarda só o SHA-256 | 30 dias de validade; sair apaga a sessão (`DELETE /sessoes`); a limpeza periódica (ADR-007) apaga as expiradas em cerca de 1 h; a exclusão da conta apaga todas | token de 256 bits; revogação em massa no plano de incidentes |
| Freio de força bruta | `tentativas_de_entrada`: `conta_id`, `inicio_da_janela`, `tentativas` (sem e-mail nem IP); em memória do processo: contadores por IP, por SHA-256 do e-mail com IP e por conta | proteger as contas e o serviço contra tentativa de senha e abuso | legítimo interesse (art. 7º, IX), com o mínimo de dados | só o processo da API | tabela: janela de 1 h, apagada pela limpeza periódica e pelo cascade da exclusão; memória: até a janela vencer ou o processo reiniciar | e-mail nunca guardado em claro; IPv6 contado pelo prefixo /64 |
| Perfil | `perfis`: `nome`, `cidade`, `cidade_normalizada`, `descricao`, `habilidades`, `atualizado_em` | mostrar quem é a pessoa a quem vai contratar ou trabalhar | execução de contrato (art. 7º, V) | pessoas logadas no app | enquanto a conta existir; apagado na exclusão da conta | textos livres redigidos no log; sem telefone nem localização do aparelho |
| Anúncios | `trampos`: `titulo`, `descricao`, `categoria`, `cidade`, `valor_centavos`, `prazo`, `status`, autor; `servicos`: `titulo`, `descricao`, `categoria`, `cidade`, `preco_base_centavos`, `status`, autor | publicar trampos e oferecer serviços; busca | execução de contrato (art. 7º, V) | pessoas logadas no app | até o autor excluir o anúncio ou a conta | textos livres redigidos no log; edição com controle de versão (ADR-006) |
| Candidaturas | `candidaturas`: `trampo_id`, `freelancer_id`, `mensagem`, `valor_proposto_centavos`, `status` | candidatar-se a um trampo e responder | execução de contrato (art. 7º, V) | o freelancer e o autor do trampo | até ser retirada, o trampo ser excluído ou uma das contas ser excluída | `mensagem` redigida no log |
| Mensagens | `conversas`: os dois participantes; `mensagens`: `texto`, `autor_id`, `enviada_em` | conversa entre quem tem candidatura ou contratação | execução de contrato (art. 7º, V) | os dois participantes | sem apagar uma a uma; a conversa inteira some quando uma das contas é excluída | `texto` redigido no log; só há conversa com vínculo (D4) |
| Avaliações | `avaliacoes`: `trampo_id`, `avaliador_id`, `avaliado_id`, `papel_do_avaliado`, `nota`, `destaques`, `comentario` | reputação depois de um trampo encerrado | execução de contrato (art. 7º, V) | pessoas logadas no app (inclusive quem avaliou) | imutável pela API (D59); até a exclusão de uma das duas contas; o comentário sai a pedido do titular pelo roteiro manual do `README.md` ("Remover o comentário de uma avaliação") | `comentario` redigido no log; a exportação traz as recebidas sem comentário e sem autor |
| Favoritos | `favoritos`: `dono_id`, `favorito_id`, `criado_em` | guardar a equipe favorita | execução de contrato (art. 7º, V) | só o dono da lista | até desfazer o favorito ou a exclusão de uma das contas | a pessoa favoritada não é avisada nem vê |
| Lápide da exclusão | `contas_excluidas`: id da conta e `excluida_em` (sem outro dado) | refazer a exclusão para apagar o que uma escrita em voo tenha gravado (ADR-007) | cumprimento de obrigação legal (art. 7º, II), para a eliminação pedida (art. 18, VI) [CONFIRMAR] | só a limpeza periódica | de 10 min a cerca de 70 min; a que falha espera 6 h antes de nova tentativa | o log da limpeza traz só contagens e códigos, nunca o id |
| Exportação | todos os dados da conta acima, montados em JSON em memória | portabilidade e acesso (art. 18, II e V) | cumprimento de obrigação legal (art. 7º, II) | só o titular, depois de confirmar a senha ou o Google | nada fica no servidor; no app, arquivo temporário no cache, apagado depois do compartilhamento | teto de 10 MiB (acima, pedido pelo canal, em até 15 dias, art. 19, II); uma exportação por vez por processo |
| Registros de acesso | logs da API: IP (`remoteAddress`), porta, host, método, modelo da rota (sem parâmetros nem query), status, data e hora; sem e-mail, sem `contaId` | guarda legal de registros de acesso e investigação de abuso | cumprimento de obrigação legal (art. 7º, II; Marco Civil, Lei 12.965/2014, art. 15) [CONFIRMAR se o art. 15 se aplica ao controlador] e legítimo interesse (art. 7º, IX) | [RESPONSÁVEL TÉCNICO]; autoridade com ordem judicial | no mínimo 6 meses, no máximo [PRAZO DOS REGISTROS DE ACESSO]; não são apagados pela exclusão da conta | redact do logger; acesso restrito ao destino [DESTINO DOS LOGS] |
| Cópias de segurança | cópia do banco inteiro (todas as tabelas acima) | recuperar dados depois de falha ou incidente | legítimo interesse (art. 7º, IX) e segurança (art. 46) | [RESPONSÁVEL TÉCNICO] | [PRAZO DE CÓPIAS DE SEGURANÇA]; uma conta excluída continua nas cópias até elas vencerem | [MEDIDAS DAS CÓPIAS: cifra, acesso, local] |
| Dados no aparelho | armazenamento seguro do sistema (Keychain/Keystore): token, código calculado do e-mail (D43), forma de entrada (senha ou Google), modo de uso; arquivo marcador de instalação sem dado | manter a sessão e as preferências no aparelho | execução de contrato (art. 7º, V) | só o app no aparelho | token, código e forma de entrada: até sair, excluir a conta ou a sessão expirar; modo: até desinstalar o app | `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, fora do backup; sem telemetria; sem miniatura nos recentes (Android 13+) |

## Pendências

- Preencher os marcadores entre colchetes (dono do app).
- Definir destino e guarda dos logs e das cópias de segurança, e como uma conta excluída deixa as cópias (S-D4, plano `docs/produto/planos/vistoria-seguranca.md`).
