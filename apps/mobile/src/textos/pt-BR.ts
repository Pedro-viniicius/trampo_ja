/**
 * Textos da interface (pt-BR), por tela. Entregas 2a, 2b, 2c e V2
 * (spec docs/produto/specs/visual-v2.md). Na V2 o texto que já existia
 * mantém a chave; só o valor muda quando a spec pede.
 */

const plural = (n: number, um: string, varios: string): string =>
  n === 1 ? um : varios;

const listaDeCampos = (campos: readonly string[]): string =>
  campos.length > 1
    ? `${campos.slice(0, -1).join(', ')} e ${campos[campos.length - 1]}`
    : (campos[0] ?? '');

export const textos = {
  abas: {
    inicio: 'Início',
    buscar: 'Buscar',
    publicar: 'Publicar',
    conversas: 'Conversas',
    perfil: 'Perfil',
    // V2: abas por modo (freela: Início, Meus trampos, Conversas, Perfil;
    // contratante: Início, Demandas, Buscar, Mensagens, Perfil).
    meusTrampos: 'Meus trampos',
    demandas: 'Demandas',
    mensagens: 'Mensagens',
  },
  gerais: {
    publicadoEm: (data: string): string => `Publicado em ${data}`,
    toastFechar: 'Fechar aviso',
    ajudaValor: 'Digite o valor em reais, por exemplo 150,00.',
    tentarDeNovo: 'Tentar de novo',
    carregarMais: 'Carregar mais',
    voltar: 'Voltar',
    cancelar: 'Cancelar',
    carregando: 'Carregando…',
    semConexaoFaixa:
      'Sem conexão. Ações que precisam de internet ficam indisponíveis.',
    conexaoDeVolta: 'Conexão de volta.',
    contador: (n: number, limite: number): string =>
      `${n} de ${limite} caracteres`,
    contadorFaltam: (faltam: number): string =>
      faltam === 1 ? 'Falta 1 caractere.' : `Faltam ${faltam} caracteres.`,
    contadorLimite: (limite: number): string =>
      `Limite de ${limite} caracteres atingido.`,
    contadorCortado: (limite: number): string =>
      `O texto passou de ${limite} caracteres e foi cortado.`,
    verTodos: 'Ver todos',
    fechar: 'Fechar',
    tipoTrampo: 'Trampo',
    tipoServico: 'Serviço',
    status: (rotulo: string): string => `Status: ${rotulo}`,
    // V2
    /** Rótulo falado da nota (o número também aparece em texto). */
    nota: (nota: string): string => `Nota ${nota} de 5`,
    maisOpcoes: 'Mais opções',
    agoraNao: 'Agora não',
  },
  modo: {
    /** Cartão de modo no Perfil do freela (leva ao modo contratante). */
    cartaoFreela: {
      titulo: 'Modo contratante',
      descricao: 'Quero contratar também',
    },
    /** Cartão de modo no Perfil da empresa (leva ao modo freela). */
    cartaoContratante: {
      titulo: 'Modo freela',
      descricao: 'Quero trabalhar como freela também',
    },
    trocarParaContratante: 'Trocar para o modo contratante',
    trocarParaFreela: 'Trocar para o modo freela',
    ativoFreela: 'Modo freela ativo',
    ativoContratante: 'Modo contratante ativo',
  },
  entrada: {
    frase: 'Ache trampo. Ache quem faça.',
    criarConta: 'Criar conta',
    jaTenhoConta: 'Já tenho conta',
    logo: 'Logo do Trampo Já',
  },
  entrar: {
    titulo: 'Bora pro próximo trampo?',
    subtitulo: 'Entre para ver trampos perto de você.',
    email: 'E-mail',
    senha: 'Senha',
    mostrarSenha: 'Mostrar senha',
    ocultarSenha: 'Ocultar senha',
    entrar: 'Entrar',
    entrando: 'Entrando…',
    criarConta: 'Criar conta',
    semConta: 'Ainda não tem conta?',
  },
  cadastro: {
    titulo: 'Cadastre-se!',
    objetivo: 'Qual é o seu objetivo principal?',
    querContratar: 'Quero contratar',
    querTrampar: 'Quero trampar',
    dicaContratar: 'Você pode alternar para trabalhador no seu perfil.',
    dicaTrampar: 'Você pode alternar para contratante no seu perfil.',
    escolhaObjetivo: 'Escolha um objetivo para continuar',
    email: 'E-mail',
    senha: 'Senha',
    ajudaSenha: 'Mínimo de 8 caracteres',
    mostrarSenha: 'Mostrar senha',
    ocultarSenha: 'Ocultar senha',
    criarConta: 'Criar conta',
    criando: 'Criando conta…',
    jaTenhoConta: 'Já tenho conta',
    privacidade:
      'Seu nome, cidade, sobre você e habilidades aparecem para quem estiver logado no app. Seu e-mail é usado só para a sua conta e nunca aparece.',
    aceite:
      'Ao criar a conta, você concorda com os Termos de uso e com a Política de privacidade.',
    aceiteTermos: 'Termos de uso',
    aceitePolitica: 'Política de privacidade',
  },
  // Login com Google (spec login-google): botão, separador e confirmação.
  acessoGoogle: {
    continuar: 'Continuar com Google',
    confirmar: 'Confirmar com Google',
    aguardando: 'Aguardando o Google…',
    entrando: 'Entrando…',
    dica: 'Abre a escolha da sua conta do Google',
    separador: 'ou use seu e-mail',
    semConexaoMotivo: 'Sem conexão. Conecte-se para entrar com Google.',
  },
  concluirCadastroGoogle: {
    titulo: 'Falta pouco!',
    /** Seguido do e-mail (em negrito) e de ponto final. */
    antesDoEmail:
      'Você vai criar sua conta no Trampo Já com a conta do Google ',
    semEmail:
      'Você vai criar sua conta no Trampo Já com a sua conta do Google.',
    criarConta: 'Criar conta',
    criando: 'Criando conta…',
    cancelar: 'Cancelar',
    semConexaoMotivo: 'Sem conexão. Conecte-se para criar a conta.',
  },
  confirmacaoGoogle: {
    titulo: 'Confirme que é você',
    texto: 'Escolha de novo a sua conta do Google para continuar.',
    confirmado: (email: string): string => `Confirmado com Google: ${email}`,
    confirmadoSemEmail: 'Confirmado com Google.',
    motivo: 'Confirme com Google para continuar.',
    indisponivel:
      'A confirmação com Google não está disponível neste aparelho agora. Tente de novo mais tarde.',
  },
  inicio: {
    saudacao: (nome: string): string => `Olá, ${nome}`,
    saudacaoSemNome: 'Olá!',
    buscar: 'Buscar trampos',
    publicarTrampo: 'Publicar trampo',
    ofertarServico: 'Ofertar serviço',
    trampos: 'Trampos recentes',
    servicos: 'Serviços recentes',
    vazio: 'Ainda não há anúncios',
    vazioTexto: 'Assim que alguém publicar, aparece aqui.',
    minhasCandidaturas: 'Ver meus trampos',
    erroSecao: 'Não foi possível carregar esta parte.',
  },
  inicioFreela: {
    titulo: 'Encontre seu próximo trampo',
    destaque: 'Suas candidaturas',
    emAnalise: (n: number): string => `${n} em análise`,
    verMeusTrampos: 'Ver meus trampos',
    semCandidaturas: 'Você ainda não se candidatou',
    acompanhe: 'Veja em que pé está cada uma',
    verTrampos: 'Ver trampos abertos',
    cidade: 'Cidade',
    mostrandoNaCidade: 'Mostrando trampos nesta cidade',
    todas: 'Todas',
  },
  inicioContratante: {
    ola: 'Olá,',
    precisa: 'Precisa de gente hoje?',
    publique: 'Publique uma demanda em 1 minuto.',
    novaDemanda: 'Publicar nova demanda',
    abertas: 'Demandas abertas',
    verDemandas: 'Ver demandas',
    interessados: (n: number): string =>
      `${n} ${plural(n, 'interessado', 'interessados')}`,
    semDemandas: 'Você ainda não publicou demandas',
    semDemandasTexto: 'Publique a primeira e receba candidaturas.',
    semAbertasTexto: 'As demandas em andamento e encerradas estão em Demandas.',
    equipe: 'Minha equipe favorita',
    verPerfil: 'Ver perfil',
    recontratar: 'Recontratar',
    recontratarCom: (nome: string): string => `Recontratar ${nome}`,
  },
  buscar: {
    titulo: 'Buscar',
    campo: 'Buscar trampos e serviços',
    tituloTrampos: 'Buscar trampos',
    campoTrampos: 'Buscar por trampo ou categoria',
    abaTrampos: 'Trampos',
    abaServicos: 'Serviços',
    categoria: 'Categoria',
    cidade: 'Cidade',
    todasCategorias: 'Todas as categorias',
    todasCidades: 'Todas as cidades',
    limparFiltros: 'Limpar filtros',
    resultados: (n: number, temMais: boolean): string =>
      `${n}${temMais ? '+' : ''} ${plural(n, 'resultado', 'resultados')}`,
    semResultados:
      'Nenhum resultado para essa busca. Tente outras palavras ou limpe os filtros.',
    inicial: 'Comece por uma categoria',
    inicialTexto: 'Escolha uma categoria ou digite o que você procura.',
    aplicar: 'Aplicar',
    pesquisarCategoria: 'Pesquisar categoria',
    pesquisarCidade: 'Pesquisar cidade',
    semOpcoes: 'Nenhuma opção com esse nome. Tente outras letras.',
    tocarParaEscolher: 'Toque para escolher uma opção',
  },
  detalheTrampo: {
    titulo: 'Trampo',
    valor: 'Valor',
    prazo: 'Prazo',
    semPrazo: 'Sem prazo definido',
    descricao: 'Descrição',
    lerMais: 'Ler mais',
    lerMenos: 'Ler menos',
    publicadoPor: 'Publicado por',
    candidatar: 'Quero me candidatar',
    jaCandidatou: 'Candidatura enviada',
    verCandidaturas: (n: number): string => `Ver candidaturas (${n})`,
    fechado: 'Este trampo não recebe mais candidaturas.',
    local: 'Local',
    seloAberto: 'Aberto',
    seloEmAndamento: 'Em andamento',
    seloEncerrado: 'Encerrado',
  },
  detalheServico: {
    titulo: 'Serviço',
    precoBase: 'Preço base',
    descricao: 'Descrição',
    lerMais: 'Ler mais',
    lerMenos: 'Ler menos',
    ofertadoPor: 'Ofertado por',
    conversar: 'Conversar',
    semRelacao:
      'Você só pode conversar com quem tem uma candidatura ou contratação com você.',
  },
  conversas: {
    titulo: 'Mensagens',
    subtituloFreela: 'Converse com seus contratantes',
    subtituloContratante: 'Converse com os profissionais',
    buscar: 'Buscar conversa',
    semResultadoDaBusca: 'Nenhuma conversa com esse nome.',
    contexto: (titulo: string): string => `Sobre: ${titulo}`,
    /** Só preenchem o campo: a pessoa revisa e envia. */
    respostasRapidas: ['Estou a caminho', 'Cheguei!', 'Vou atrasar 10 min'],
    respostasRapidasRotulo: 'Respostas rápidas',
    usarResposta: (texto: string): string => `Escrever "${texto}"`,
    diaHoje: 'Hoje',
    diaOntem: 'Ontem',
    /** Faixa de contexto do chat (quadro 09): o toque abre o trampo. */
    abrirTrampoDaFaixa: (
      titulo: string,
      status: string,
      valor: string,
    ): string => `Abrir ${titulo}. ${status}. ${valor}`,
    previaMinha: (texto: string): string => `Você: ${texto}`,
    vazio: 'Nenhuma conversa ainda',
    vazioTexto:
      'Suas conversas aparecem aqui depois de uma candidatura ou contratação.',
    previaVazia: 'Nenhuma mensagem ainda',
    perfilIndisponivel: 'Perfil indisponível',
    abrindo: 'Abrindo…',
    semConexaoParaConversar: 'Sem conexão. Conecte-se para conversar.',
    abrirConversaCom: (nome: string | null): string =>
      nome ? `Abrir conversa com ${nome}` : 'Abrir conversa com esta pessoa',
    /** Rótulo falado da linha da lista: quem, última mensagem e hora. */
    linhaDaLista: (
      nome: string | null,
      previa: string | null,
      hora: string,
    ): string =>
      `${nome ? `Abrir conversa com ${nome}` : 'Abrir conversa com esta pessoa'}. ${
        previa
          ? `Última mensagem: ${previa}, ${hora}`
          : 'Nenhuma mensagem ainda'
      }`,
    // Tela da conversa.
    campo: 'Escreva uma mensagem',
    enviar: 'Enviar',
    semMensagens: 'Nenhuma mensagem ainda. Que tal começar?',
    semConexaoNoCampo:
      'Sem conexão. Sua mensagem fica aqui até a conexão voltar.',
    atualizacaoFalhando:
      'Não foi possível atualizar a conversa. Tentando de novo.',
    indisponivelTitulo: 'Conversa indisponível',
    indisponivelTexto: 'Esta conversa não existe ou você não tem acesso a ela.',
    // Bolhas.
    naoEnviada: 'Não enviada. Toque para tentar de novo.',
    dicaTentarDeNovo: 'Toque para tentar de novo',
    novaMensagemDe: (nome: string | null): string =>
      `Nova mensagem de ${nome ?? 'outra pessoa'}`,
    rotuloEnviando: 'Enviando',
    rotuloNaoEnviada: 'Não enviada',
    deNome: (nome: string | null, hora: string | null): string => {
      const quem = nome ?? 'Outra pessoa';
      return hora ? `${quem}, ${hora}` : quem;
    },
    minha: (hora: string | null): string => (hora ? `Você, ${hora}` : 'Você'),
  },
  perfil: {
    titulo: 'Perfil',
    editar: 'Editar perfil',
    minhasCandidaturas: 'Minhas candidaturas',
    meusTrampos: 'Meus trampos',
    meusServicos: 'Meus serviços',
    sair: 'Sair',
    contaEPrivacidade: 'Conta e privacidade',
    sairTitulo: 'Sair da conta?',
    sairConfirmar: 'Sair',
    sairCancelar: 'Cancelar',
    sobre: 'Sobre',
    habilidades: 'Habilidades',
    semDescricao: 'Sem descrição.',
    falta: (campos: readonly string[]): string =>
      `Falta: ${listaDeCampos(campos)}`,
    avisoIncompleto: (campos: readonly string[]): string =>
      `Complete seu perfil para publicar e se candidatar. Falta: ${listaDeCampos(campos)}.`,
    completar: 'Completar perfil',
    camposNome: 'nome',
    camposCidade: 'cidade',
    camposHabilidades: 'habilidades',
    // V2
    ajustes: 'Ajustes da conta',
    modoRotulo: 'Modo',
    candidaturasEnviadas: (n: number): string =>
      `${n} ${plural(n, 'candidatura enviada', 'candidaturas enviadas')}`,
    confirmadas: (n: number): string =>
      `${n} ${plural(n, 'aceita', 'aceitas')}`,
    abaAvaliacoes: (nota: string): string => `Avaliações ${nota}`,
    resumo: 'Resumo',
    dicas: 'Dicas & minicursos',
    tituloEmpresa: 'Perfil da empresa',
    infoEmpresa: 'Informações da empresa',
    infoEmpresaTexto: 'Cidade e sobre a empresa',
    editarTexto: 'Foto, bio e nome',
  },
  editarPerfil: {
    titulo: 'Editar perfil',
    tituloCompletar: 'Complete seu perfil',
    introCompletar: 'Falta pouco para publicar e se candidatar.',
    nome: 'Nome',
    cidade: 'Cidade',
    descricao: 'Sobre você (opcional)',
    habilidades: 'Habilidades',
    adicionarHabilidade: 'Adicionar habilidade',
    adicionar: 'Adicionar',
    remover: (habilidade: string): string => `Remover ${habilidade}`,
    salvar: 'Salvar alterações',
    salvando: 'Salvando…',
    agoraNao: 'Agora não',
    avisoVisibilidade:
      'Nome, cidade, descrição e habilidades aparecem para quem usa o Trampo Já. Não coloque telefone, endereço ou documentos.',
    sucesso: 'Perfil atualizado.',
    carregando: 'Carregando seu perfil…',
    erroAoCarregar: 'Não foi possível carregar seu perfil. Nada foi alterado.',
    semConexaoParaCarregar: 'Sem conexão. Conecte-se para editar seu perfil.',
  },
  avisoPerfil: {
    // Aviso D9: no lugar do formulário ou do botão quando o perfil não está completo.
    mensagem: (campos: readonly string[]): string =>
      campos.length > 0
        ? `Complete seu perfil para publicar e se candidatar. Falta: ${listaDeCampos(campos)}.`
        : 'Complete seu perfil para publicar e se candidatar.',
    completar: 'Completar perfil',
    agoraNao: 'Agora não',
  },
  escolhaDePublicacao: {
    titulo: 'Publicar',
    pergunta: 'O que você quer fazer?',
    trampo: 'Publicar trampo',
    trampoAjuda: 'Preciso de alguém para fazer um serviço.',
    servico: 'Ofertar serviço',
    servicoAjuda: 'Quero oferecer o que sei fazer.',
  },
  formularioDeAnuncio: {
    tituloTrampo: 'Nova demanda',
    tituloServico: 'Ofertar serviço',
    titulo: 'Título',
    descricao: 'Descrição',
    categoria: 'Categoria',
    escolherCategoria: 'Escolher categoria',
    pesquisarCategoria: 'Pesquisar categoria',
    cidade: 'Cidade',
    cidadeOpcional: 'Cidade (opcional)',
    ajudaCidadeServico:
      'Sem cidade, o serviço aparece em todas as buscas por categoria.',
    valor: 'Valor (R$)',
    precoBase: 'Preço base (R$)',
    prazo: 'Prazo (opcional)',
    ajudaPrazo:
      'Digite dia, mês e ano; as barras entram sozinhas. Exemplo: 31/12/2026.',
    avisoVisibilidade:
      'Título, descrição e cidade aparecem para quem usa o Trampo Já. Não coloque telefone, endereço ou documentos.',
    publicarTrampo: 'Publicar demanda',
    ofertarServico: 'Ofertar serviço',
    enviando: 'Enviando…',
    semConexaoMotivo: 'Sem conexão. Conecte-se para publicar.',
    publicadoTrampo: 'Demanda publicada!',
    publicadoTrampoTexto: 'Ela já aparece na busca.',
    publicadoServico: 'Serviço ofertado!',
    publicadoServicoTexto: 'Ele já aparece na busca.',
    verTrampo: 'Ver demanda',
    verServico: 'Ver serviço',
    publicarOutro: 'Publicar outra',
    ofertarOutro: 'Ofertar outro',
    /** Rodapé do formulário: o valor como foi digitado. */
    valorNoRodape: (valor: string): string => `R$ ${valor}`,
  },
  candidatar: {
    titulo: 'Quero me candidatar',
    mensagem: 'Mensagem para o empregador',
    valor: 'Valor proposto (R$)',
    avisoVisibilidade:
      'Quem publicou o trampo vê seu nome, sua mensagem e o valor proposto.',
    enviar: 'Enviar candidatura',
    enviando: 'Enviando…',
    semConexaoMotivo: 'Sem conexão. Conecte-se para enviar sua candidatura.',
    fecharFolha: 'Fechar candidatura',
    aceita: 'Candidatura aceita. Que tal combinar os detalhes na conversa?',
    verCandidaturas: (n: number | null): string =>
      n === null ? 'Ver candidaturas' : `Ver candidaturas (${n})`,
    fecharAviso: 'Fechar aviso',
  },
  selos: {
    pendente: 'Pendente',
    aceita: 'Aceita',
    recusada: 'Recusada',
    aberto: 'Aberto',
    emAndamento: 'Em andamento',
    ativo: 'Ativo',
    encerrado: 'Encerrado',
  },
  candidaturasRecebidas: {
    titulo: 'Candidaturas recebidas',
    vazio: 'Nenhuma candidatura ainda',
    vazioTexto: 'Assim que alguém se candidatar, aparece aqui.',
    aceitar: 'Aceitar candidatura',
    aceitarDe: (nome: string | null): string =>
      nome ? `Aceitar candidatura de ${nome}` : 'Aceitar esta candidatura',
    conversarCom: (nome: string | null): string =>
      nome ? `Conversar com ${nome}` : 'Conversar com esta pessoa',
    aceitando: 'Aceitando…',
    confirmarTitulo: (nome: string | null): string =>
      `Aceitar ${nome ?? 'esta candidatura'}?`,
    confirmarTexto:
      'As outras candidaturas serão recusadas. Isso não pode ser desfeito.',
    confirmar: 'Aceitar',
    cancelar: 'Cancelar',
    perfilIndisponivel: 'Perfil indisponível',
    valorProposto: 'Valor proposto',
    enviadaEm: (data: string): string => `Enviada em ${data}`,
    verPerfil: (nome: string | null): string =>
      `Ver perfil de ${nome ?? 'candidato'}`,
    trampoEmAndamento: 'Esta demanda está em andamento.',
    trampoEncerrado: 'Esta demanda está encerrada.',
    semConexaoMotivo: 'Sem conexão. Conecte-se para aceitar.',
    aceitaToast:
      'Candidatura aceita. Que tal combinar os detalhes na conversa?',
    conversar: 'Conversar',
  },
  candidaturaEnviada: {
    titulo: 'Candidatura enviada!',
    texto: (autor: string): string =>
      `${autor} vai analisar seu perfil. Acompanhe a resposta em Meus trampos.`,
    textoSemAutor: 'Acompanhe a resposta em Meus trampos.',
    passos: {
      enviada: 'Enviada',
      emAnalise: 'Em análise',
      confirmado: 'Confirmado',
      recusada: 'Recusada',
    },
    passo: (n: number, rotulo: string): string => `Passo ${n} de 3: ${rotulo}`,
    verMeusTrampos: 'Ver em Meus trampos',
    buscarMais: 'Buscar mais trampos',
  },
  meusTrampos: {
    titulo: 'Meus trampos',
    subtitulo: 'Acompanhe candidaturas e trabalhos',
    abaAnalise: 'Em análise',
    abaConfirmados: 'Confirmados',
    abaEncerrados: 'Encerrados',
    vazioAnalise: 'Nenhuma candidatura em análise',
    vazioConfirmados: 'Quando um contratante aceitar, aparece aqui.',
    vazioEncerrados: 'Nada por aqui ainda.',
    verTrampos: 'Ver trampos abertos',
    mensagem: 'Mensagem',
    mensagemPara: (nome: string | null): string =>
      nome ? `Mensagem para ${nome}` : 'Mandar mensagem',
    publicadoPor: (nome: string): string => `Por ${nome}`,
  },
  demandas: {
    titulo: 'Demandas',
    nova: 'Nova demanda',
    abaAbertas: 'Abertas',
    abaAndamento: 'Em andamento',
    abaEncerradas: 'Encerradas',
    criadaEm: (data: string): string => `Criada em ${data}`,
    verCandidatos: 'Ver candidatos',
    verCandidatosDe: (titulo: string): string => `Ver candidatos de ${titulo}`,
    verCandidatosComN: (n: number): string => `Ver candidatos (${n})`,
    editarDe: (titulo: string): string => `Editar ${titulo}`,
    abrirDemanda: (titulo: string): string => `Abrir ${titulo}`,
    vazioAbertas: 'Nenhuma demanda aberta',
    vazioAndamento: 'Nenhuma demanda em andamento',
    vazioEncerradas: 'Nenhuma demanda encerrada',
    publicar: 'Publicar demanda',
    confirmado: 'Confirmado',
  },
  candidatos: {
    subtitulo: (n: number): string =>
      `${n} ${plural(n, 'candidato', 'candidatos')}`,
    vazio: 'Ainda sem candidaturas. Quando alguém se candidatar, aparece aqui.',
  },
  buscarFreelancers: {
    titulo: 'Buscar freelancers',
    campo: 'Buscar por serviço, nome ou categoria',
    filtros: 'Filtros',
    filtrosAtivos: (n: number): string =>
      `Filtros, ${n} ${plural(n, 'ativo', 'ativos')}`,
    verServico: 'Ver serviço',
    verServicoDe: (nome: string): string => `Ver serviço de ${nome}`,
    aPartirDe: (valor: string): string => `A partir de ${valor}`,
  },
  dicas: {
    titulo: 'Dicas & minicursos',
    subtitulo: 'Aprenda e chegue bem no trampo',
    sobretitulo: 'Seu próximo passo',
    destaque: 'Prepare-se para novas oportunidades',
    destaqueTexto: 'Aprenda algo novo em poucos minutos.',
    explorar: 'Explorar conteúdos',
    categorias: 'Categorias',
    conteudos: (n: number): string =>
      `${n} ${plural(n, 'conteúdo', 'conteúdos')}`,
    todos: 'Todos',
    categoria: {
      conseguir_trabalho: 'Conseguir trabalho',
      atendimento: 'Atendimento ao cliente',
      garcom_e_cozinha: 'Garçom e cozinha',
      eventos: 'Eventos',
      comercio_e_estoque: 'Comércio e estoque',
      seguranca: 'Segurança no trabalho',
    },
    paraComecar: 'Dicas para começar',
    tipoDica: 'Dica rápida',
    tipoMinicurso: 'Minicurso',
    minutos: (n: number): string => `${n} min`,
    paraLembrar: 'Para lembrar',
    voltar: 'Voltar às dicas',
    vazio: 'Nenhum conteúdo nesta categoria ainda.',
  },
  avaliar: {
    titulo: 'Avaliar profissional',
    tituloContratante: 'Avaliar contratante',
    notaRotulo: 'Nota',
    notaVazia: 'Toque nas estrelas',
    /** Índice = nota − 1. */
    notas: ['Ruim', 'Regular', 'Bom', 'Muito bom', 'Excelente!'],
    rotuloEstrela: (n: number): string =>
      `${n} ${plural(n, 'estrela', 'estrelas')}`,
    destaques: 'O que se destacou?',
    /** Destaques de quem é avaliado como freela (códigos da API). */
    destaquesFreela: {
      pontual: 'Pontual',
      organizado: 'Organizado',
      rapido: 'Rápido',
      educado: 'Educado',
      proativo: 'Proativo',
    },
    /** Destaques de quem é avaliado como contratante (códigos da API). */
    destaquesContratante: {
      pagamento_em_dia: 'Pagamento em dia',
      ambiente_organizado: 'Ambiente organizado',
      instrucoes_claras: 'Instruções claras',
      respeitoso: 'Respeitoso',
      pontual: 'Pontual',
    },
    comentario: 'Deixe seu comentário (opcional)',
    favoritar: 'Favoritar para a próxima demanda',
    favoritarTexto: 'Essa pessoa entra na sua equipe favorita.',
    enviar: 'Enviar avaliação',
    enviando: 'Enviando…',
    escolhaNota: 'Escolha uma nota',
    enviada: 'Avaliação enviada.',
    enviadaSemFavorito:
      'Avaliação enviada, mas não foi possível favoritar. Você pode favoritar no perfil.',
    jaAvaliado: 'Você já avaliou este trampo',
    semProfissional: 'Esta demanda foi encerrada sem profissional contratado.',
    avaliar: 'Avaliar',
    avaliarProfissional: 'Avaliar profissional',
    /** Rótulo falado dos botões "Avaliar" dos cartões. */
    avaliarDe: (titulo: string): string => `Avaliar ${titulo}`,
    /**
     * Selo "Avaliado com N ★": o texto e a estrela vão separados, para a
     * estrela nunca cair sozinha na linha de baixo (F2, etapa 12).
     */
    avaliadoComNota: (n: number): string => `Avaliado com ${n}`,
    estrela: '★',
    avaliadoComFalado: (n: number): string =>
      `Avaliado com ${n} ${plural(n, 'estrela', 'estrelas')}`,
    semConexaoMotivo: 'Sem conexão. Conecte-se para enviar a avaliação.',
  },
  avaliacoes: {
    titulo: 'Avaliações',
    resumo: (media: string, total: number): string =>
      `${media} (${total} ${plural(total, 'avaliação', 'avaliações')})`,
    recebidas: (n: number): string =>
      `${n} ${plural(n, 'avaliação recebida', 'avaliações recebidas')}`,
    semAvaliacoes: 'Ainda sem avaliações',
    semAvaliacoesTexto: 'As avaliações aparecem aqui depois dos trampos.',
    recebidasTitulo: 'Avaliações recebidas',
    destaquesRotulo: 'Destaques',
    comentarioDe: (autor: string): string => `Comentário de ${autor}`,
  },
  favoritos: {
    favoritar: (nome: string): string => `Favoritar ${nome}`,
    favoritado: 'Na sua equipe favorita.',
    erro: 'Não foi possível atualizar a equipe favorita. Tente de novo.',
    /** 404 do `PUT /favoritos`: sem vínculo com a pessoa. */
    semVinculo: 'Só dá para favoritar quem já trabalhou ou conversou com você.',
  },
  minhasCandidaturas: {
    titulo: 'Minhas candidaturas',
    vazio: 'Você ainda não se candidatou',
    vazioTexto: 'Quando você se candidatar a um trampo, ele aparece aqui.',
    buscarTrampos: 'Buscar trampos',
    trampoIndisponivel: 'Trampo indisponível',
    valorProposto: 'Valor proposto',
    enviadaEm: (data: string): string => `Enviada em ${data}`,
  },
  meusAnuncios: {
    tituloTrampos: 'Meus trampos',
    tituloServicos: 'Meus serviços',
    vazioTrampos: 'Você ainda não publicou trampos',
    vazioTrampoTexto: 'Publique um trampo e receba candidaturas.',
    vazioServicos: 'Você ainda não ofertou serviços',
    vazioServicoTexto: 'Ofereça o que você sabe fazer para ser encontrado.',
    publicarTrampo: 'Publicar trampo',
    ofertarServico: 'Ofertar serviço',
    semConexaoParaCarregarMais: 'Sem conexão. Conecte-se para carregar mais.',
    maisCarregados: (k: number, tipo: 'trampo' | 'servico'): string =>
      tipo === 'trampo'
        ? `${k} ${k === 1 ? 'demanda' : 'demandas'} a mais ${k === 1 ? 'carregada' : 'carregadas'}.`
        : `${k} ${k === 1 ? 'serviço' : 'serviços'} a mais ${k === 1 ? 'carregado' : 'carregados'}.`,
    fimDaLista: (n: number, tipo: 'trampo' | 'servico'): string =>
      `Isso é tudo: ${n} ${tipo === 'trampo' ? 'demandas' : 'serviços'}.`,
  },
  anuncio: {
    maisOpcoes: (titulo: string): string => `Mais opções de ${titulo}`,
    folhaTitulo: (titulo: string): string => `Opções de ${titulo}`,
    editar: 'Editar',
    encerrarTrampo: 'Encerrar demanda',
    excluirTrampo: 'Excluir demanda',
    excluirServico: 'Excluir serviço',
    // Motivos das ações desabilitadas.
    motivoEditarComCandidaturas:
      'Não dá para editar uma demanda que já recebeu candidaturas.',
    motivoEditarEmAndamento: 'Não dá para editar uma demanda que já começou.',
    motivoEditarEncerrado: 'Não dá para editar uma demanda encerrada.',
    motivoExcluirNaoAberto: 'Só demanda aberta pode ser excluída.',
    motivoSemConexao: 'Sem conexão. Conecte-se para continuar.',
    // Encerrar (uma mensagem por status; encerrado não volta a abrir).
    encerrarTitulo: 'Encerrar esta demanda?',
    encerrarTextoAberto:
      'Ela sai da busca e deixa de receber candidaturas. As candidaturas pendentes são recusadas e as conversas continuam. Isso não pode ser desfeito.',
    encerrarTextoEmAndamento:
      'Ela é dada como encerrada. As conversas continuam. Isso não pode ser desfeito.',
    encerrarConfirmar: 'Encerrar demanda',
    encerrando: 'Encerrando…',
    // Excluir.
    excluirTrampoTitulo: 'Excluir esta demanda?',
    excluirTrampoTexto: (candidaturas: number): string =>
      candidaturas > 0
        ? `Ela some da busca e ${plural(candidaturas, 'a candidatura recebida também', `as ${candidaturas} candidaturas recebidas também`)}. As conversas continuam. Isso não pode ser desfeito.`
        : 'Ela some da busca. Isso não pode ser desfeito.',
    excluirServicoTitulo: 'Excluir este serviço?',
    excluirServicoTexto:
      'Este serviço some da busca. Isso não pode ser desfeito.',
    excluindo: 'Excluindo…',
    cancelar: 'Cancelar',
    // Resultados.
    trampoEncerrado: 'Demanda encerrada.',
    trampoExcluido: 'Demanda excluída.',
    servicoExcluido: 'Serviço excluído.',
    jaNaoExiste: 'Este anúncio já não existe.',
    folhaAtualizada:
      'Este anúncio mudou enquanto você olhava. Atualizamos as opções.',
    folhaAtualizando: 'Atualizando as opções…',
    erroAoEncerrar: 'Não foi possível encerrar. Tente de novo.',
    erroAoExcluir: 'Não foi possível excluir. Tente de novo.',
    // Edição.
    tituloEditarTrampo: 'Editar demanda',
    tituloEditarServico: 'Editar serviço',
    salvarAlteracoes: 'Salvar alterações',
    salvando: 'Salvando…',
    alteracoesSalvas: 'Alterações salvas.',
    semConexaoParaSalvar: 'Sem conexão. Conecte-se para salvar.',
    conflito:
      'Este anúncio foi alterado em outro lugar. Veja a versão atual; o que você mudou fica mantido. Salvar sem ver a versão atual não vai funcionar.',
    verVersaoAtual: 'Ver versão atual',
    dispensarConflito: 'Fechar aviso',
    naoEditavel: 'Esta demanda não pode mais ser editada.',
    erroAoCarregar: 'Não foi possível carregar o anúncio.',
    descartarTitulo: 'Descartar alterações?',
    descartarTexto: 'O que você mudou nesta tela será perdido.',
    descartar: 'Descartar',
    continuarEditando: 'Continuar editando',
  },
  candidatura: {
    retirar: 'Retirar candidatura',
    retirando: 'Retirando…',
    retirarDe: (titulo: string | null): string =>
      titulo ? `Retirar candidatura de ${titulo}` : 'Retirar esta candidatura',
    retirarTitulo: 'Retirar sua candidatura?',
    retirarTexto:
      'O empregador deixa de ver sua proposta. Você pode se candidatar de novo enquanto o trampo estiver aberto.',
    manter: 'Manter candidatura',
    fecharAviso: 'Fechar aviso',
    retirada: 'Candidatura retirada.',
    erroAoRetirar: 'Não foi possível retirar. Tente de novo.',
    respondida: 'Esta candidatura já foi respondida e não pode ser retirada.',
    semConexaoMotivo: 'Sem conexão. Conecte-se para retirar.',
  },
  contaEPrivacidade: {
    titulo: 'Conta e privacidade',
    secaoDados: 'Seus dados',
    secaoSobre: 'Sobre o app',
    exportar: 'Exportar meus dados',
    exportarDescricao: 'Baixe uma cópia do que o app guarda sobre você',
    excluir: 'Excluir minha conta',
    excluirDescricao: 'Apaga seu perfil, seus anúncios e suas conversas',
    politica: 'Política de privacidade',
    termos: 'Termos de uso',
    sair: 'Sair',
    semConexaoMotivo: 'Sem conexão. Conecte-se para continuar.',
  },
  excluirConta: {
    titulo: 'Excluir minha conta',
    alerta: 'Esta ação não pode ser desfeita.',
    oQueAcontece: 'O que acontece',
    itens: [
      'Seu perfil, seus trampos e seus serviços são apagados.',
      'Suas candidaturas, e as recebidas nos seus trampos, são apagadas.',
      'Suas conversas somem para você e para a outra pessoa, com todas as mensagens.',
      'Você sai da conta neste aparelho e em todos os outros.',
    ],
    dica: 'Quer guardar seus dados antes?',
    dicaLink: 'Exporte uma cópia.',
    senha: 'Senha',
    mostrarSenha: 'Mostrar senha',
    ocultarSenha: 'Ocultar senha',
    ajudaSenha: 'Digite sua senha para confirmar que é você.',
    excluir: 'Excluir minha conta',
    excluindo: 'Excluindo…',
    cancelar: 'Cancelar',
    motivoSenha: 'Digite sua senha para continuar.',
    semConexaoMotivo:
      'Sem conexão. Sua conta não foi excluída. Conecte-se e tente de novo.',
    erroServidor:
      'Algo deu errado do nosso lado. Sua conta não foi excluída. Tente de novo em instantes.',
    dialogoTitulo: 'Excluir a conta de vez?',
    dialogoTexto:
      'Seu perfil, seus anúncios e suas conversas deixam de existir. Isso não pode ser desfeito.',
    dialogoConfirmar: 'Sim, excluir minha conta',
    dialogoCancelar: 'Cancelar',
  },
  exportarDados: {
    titulo: 'Exportar meus dados',
    intro: 'Gere um arquivo com os dados da sua conta e guarde uma cópia.',
    oQueVem: 'O que vem no arquivo',
    itens: [
      'Seu e-mail e as datas da conta.',
      'Seu perfil: nome, cidade, sobre você e habilidades.',
      'Seus trampos e serviços.',
      'Suas candidaturas.',
      'As mensagens que você enviou.',
    ],
    /** Item a mais na lista, só para a conta que entra com Google (CA104). */
    itemGoogle: 'O identificador da sua conta do Google.',
    formato:
      'O arquivo é em JSON, um formato de texto que outros programas leem.',
    aviso:
      'O arquivo tem dados pessoais. Guarde em um lugar seguro, escolhido por você.',
    senha: 'Senha',
    mostrarSenha: 'Mostrar senha',
    ocultarSenha: 'Ocultar senha',
    ajudaSenha: 'Digite sua senha para confirmar que é você.',
    gerar: 'Gerar e compartilhar',
    gerarDeNovo: 'Gerar de novo',
    gerando: 'Gerando arquivo…',
    motivoSenha: 'Digite sua senha para continuar.',
    semConexaoMotivo: 'Sem conexão. Conecte-se e tente de novo.',
    gerado:
      'Arquivo gerado. Se você escolheu onde salvar ou para quem enviar, está feito. Se fechou as opções, pode gerar de novo quando quiser.',
    tituloDaFolha: 'Dados do Trampo Já',
    voltar: 'Voltar',
  },
  documentoLegal: {
    politica: 'Política de privacidade',
    termos: 'Termos de uso',
    versao: (data: string): string => `Versão de ${data}`,
    rascunho: 'Rascunho em revisão. Este texto ainda não é a versão final.',
    nestaPagina: 'Nesta página',
    voltar: 'Voltar',
  },
  erros: {
    email_invalido: 'Informe um e-mail válido, como nome@exemplo.com.',
    // Limites iguais aos da API (8 a 128).
    senha_curta: 'A senha precisa ter de 8 a 128 caracteres.',
    // A API recusa senhas comuns no cadastro (lista embutida, CA7).
    senha_comum:
      'Essa senha é muito comum. Escolha outra mais difícil de adivinhar.',
    credenciais_invalidas:
      'E-mail ou senha incorretos. Confira e tente de novo.',
    email_em_uso:
      'Não foi possível criar a conta com este e-mail. Se você já tem conta, tente entrar.',
    muitas_tentativas:
      'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.',
    muitas_tentativas_acao:
      'Você fez muitas ações em pouco tempo. Aguarde um pouco e tente de novo mais tarde.',
    senha_incorreta: 'Senha incorreta. Confira e tente de novo.',
    conta_excluida: 'Sua conta foi excluída.',
    exportacao_grande:
      'Seus dados são grandes demais para o app gerar o arquivo. Para receber uma cópia, peça pelo e-mail de contato, na seção "Seus direitos" da Política de privacidade (Perfil, Conta e privacidade).',
    compartilhamento_indisponivel:
      'Não foi possível abrir as opções de compartilhamento neste aparelho. Tente de novo.',
    sessao_expirada: 'Sua sessão expirou. Entre de novo para continuar.',
    sem_conexao: 'Sem conexão. Conecte-se e tente de novo.',
    erro_servidor: 'Algo deu errado do nosso lado. Tente de novo em instantes.',
    nao_encontrado:
      'Não encontramos isto. Pode ter sido removido. Volte e tente de novo.',
    nome_obrigatorio: 'Informe seu nome.',
    nome_tamanho: 'O nome precisa ter de 2 a 80 caracteres.',
    cidade_obrigatoria: 'Informe sua cidade.',
    cidade_tamanho: 'A cidade precisa ter de 2 a 80 caracteres.',
    descricao_tamanho:
      'O texto sobre você pode ter até 300 caracteres. Encurte um pouco.',
    habilidade_obrigatoria: 'Adicione ao menos uma habilidade.',
    habilidades_demais:
      'Você pode ter até 10 habilidades. Remova alguma para adicionar outra.',
    habilidade_tamanho: 'Cada habilidade precisa ter de 2 a 30 caracteres.',
    habilidade_invalida:
      'Esta habilidade é inválida ou já foi adicionada. Tente outro nome.',
    titulo_tamanho: 'O título precisa ter de 5 a 80 caracteres.',
    // A API recusa caractere de controle, de direção do texto ou invisível
    // (comum em texto colado) com `invalido` nos textos livres.
    texto_caractere_invalido:
      'Tem um caractere que não podemos aceitar aqui, como um símbolo invisível. Apague-o e tente de novo.',
    descricao_trampo_obrigatoria: 'Descreva o que você precisa.',
    descricao_servico_obrigatoria: 'Descreva o que você oferece.',
    descricao_anuncio_tamanho:
      'A descrição pode ter até 2.000 caracteres. Encurte um pouco.',
    categoria_obrigatoria: 'Escolha uma categoria.',
    cidade_anuncio_obrigatoria: 'Informe a cidade.',
    valor_invalido:
      'O valor precisa ser maior que zero. Digite, por exemplo, 150,00.',
    valor_proposto_invalido:
      'O valor proposto precisa ser maior que zero. Digite, por exemplo, 150,00.',
    valor_alto: 'Este valor é alto demais. Confira se digitou certo.',
    prazo_invalido:
      'Confira o prazo: dia, mês e ano, como 31/12/2026, ou deixe em branco.',
    aceite_perdido: 'Outra candidatura já foi aceita. Atualizamos a lista.',
    mensagem_obrigatoria: 'Escreva uma mensagem para o empregador.',
    mensagem_tamanho:
      'A mensagem pode ter até 2.000 caracteres. Encurte um pouco.',
    perfil_incompleto: 'Complete seu perfil para publicar e se candidatar.',
    autor_nao_pode_candidatar:
      'Você não pode se candidatar ao seu próprio trampo.',
    candidatura_duplicada: 'Você já se candidatou a este trampo.',
    trampo_nao_aberto: 'Este trampo não recebe mais candidaturas.',
    trampo_nao_editavel: 'Este trampo não pode mais ser editado.',
    candidatura_nao_pendente:
      'Esta candidatura já foi respondida. Atualizamos a lista para você.',
    conflito_de_versao:
      'Algo mudou enquanto você agia. Atualizamos a lista; tente de novo.',
    sem_vinculo:
      'Você só pode conversar com quem tem uma candidatura ou contratação com você.',
    conversa_consigo_mesmo:
      'Este anúncio é seu. Não dá para conversar com você mesmo.',
    // V2b: avaliações e equipe favorita.
    avaliacao_ja_feita: 'Você já avaliou este trampo.',
    trampo_nao_encerrado:
      'Só dá para avaliar depois que o trampo for encerrado.',
    favorito_invalido: 'Não dá para favoritar você mesmo.',
    limite_de_favoritos:
      'Sua equipe favorita chegou a 200 pessoas. Tire alguém para adicionar outra.',
    // Login com Google (D78, CA99 a CA106). Cancelar a escolha de conta não tem texto.
    token_google_invalido:
      'Não foi possível confirmar sua conta do Google. Tente de novo.',
    email_nao_verificado:
      'O e-mail desta conta do Google ainda não foi confirmado. Confirme o e-mail no Google ou use outra conta.',
    email_com_senha:
      'Este e-mail já tem conta com senha. Entre com e-mail e senha.',
    google_nao_confere:
      'Não foi possível confirmar com esta conta do Google. Confirme de novo, com a conta com que você entra no app.',
    google_indisponivel:
      'O Google não respondeu agora. Tente de novo em instantes.',
    google_nao_configurado:
      'O acesso com Google está fora do ar no momento. Tente de novo mais tarde.',
    sem_play_services:
      'Entrar com Google precisa do Google Play, que este aparelho não tem. Use seu e-mail e senha.',
  },
} as const;

export type ChaveDeErro = keyof typeof textos.erros;
