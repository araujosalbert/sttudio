export const SYSTEM_VERSION = 'v2.3.0';
export const SYSTEM_BRANCH = 'main';
export const SYSTEM_BUILD_DATE = '14/12/2026';

export const CLINIC_INFO = {
  name: 'Sttudio Sorriso',
  subtitle: 'Gestão Odontológica Integrada',
  dentistName: 'Dra. Paloma Sousa Barreto',
  dentistCro: 'CRO-BA 17.382',
  croShort: 'CROBA 17382',
  address: 'Rua General Labatut, 137 - Centro - Valença-Ba',
  cityState: 'Valença - BA',
  phone: '(75) 98709-1824',
  whatsappRaw: '5575987091824',
  email: 'Sttudiosorriso@gmail.com',
  instagram: '@sttudiosorriso',
  avatarUrl: '/assets/aistudio/image_124a8379.png'
};

export const SYSTEM_CHANGELOG = [
  {
    version: 'v2.3.0',
    date: '14/12/2026',
    branch: 'main',
    title: 'Aplicativo PWA Multiplataforma (Computadores & Celulares) com Suporte Offline',
    changes: [
      'Transformação em Progressive Web App (PWA) instalável em computadores (Windows, Mac, Linux) e dispositivos móveis (Android e iOS)',
      'Acesso direto da Área de Trabalho ou tela de início com tela cheia sem barras do navegador (display standalone)',
      'Cache inteligente offline com Service Worker para alta velocidade e tolerância a quedas de conexão',
      'Botões de instalação integrados na barra superior, menu lateral e tela de acesso com guia para iOS e desktop',
      'Indicador de conectividade em tempo real para segurança operacional da clínica'
    ]
  },
  {
    version: 'v2.2.0',
    date: '14/12/2026',
    branch: 'main',
    title: 'Agenda Clínica Local Simplificada & Remoção do Google Agenda',
    changes: [
      'Remoção completa da conexão e sincronização com o Google Agenda para operação 100% local e independente',
      'Navegação rápida de datas na Agenda Inteligente com suporte dinâmico a todos os horários de atendimento'
    ]
  },
  {
    version: 'v2.1.0',
    date: '13/12/2026',
    branch: 'main',
    title: 'Sincronismo Automático Google Agenda, Editor Word em Papel Timbrado & Rotas Limpas',
    changes: [
      'Sincronização automática e contínua com o Google Agenda buscando todos os eventos sem filtro de período',
      'Editor estilo Word exclusivo em Papel Timbrado A4 para todos os documentos da clínica',
      'Construtor rápido de medicamentos no Receituário e espaço dedicado para assinatura no final do documento',
      'Impressão compatível com iframe e navegador sem dependência de pop-ups bloqueados',
      'Rotas de navegação sincronizadas com a URL e remoção de módulos e arquivos redundantes'
    ]
  },
  {
    version: 'v2.0.0-beta',
    date: '13/12/2026',
    branch: 'beta',
    title: 'Identidade Sttudio Sorriso, Papel Timbrado, Google Agenda & Assinaturas',
    changes: [
      'Nova tela de acesso split-screen com avatar oficial e dados da clínica em Valença-BA',
      'Paleta visual atualizada em rosé suave, marrom amadeirado e vinho institucional',
      'Folha de rosto padrão aplicada em todos os documentos, receituários, orçamentos e comprovantes',
      'Seção única de assinaturas no prontuário para procedimentos executados e orçamentos autorizados',
      'TCLE & LGPD voltado ao resguardo jurídico do sistema e sigilo local',
      'Cards do Dashboard clicáveis para abertura direta das telas e filtros correspondentes',
      'Responsividade otimizada para dispositivos móveis'
    ]
  },
  {
    version: 'v1.2.0',
    date: '12/12/2026',
    branch: 'main',
    title: 'Exportação CSV, WhatsApp Automático & Equipe',
    changes: [
      'Exportação em CSV de pacientes e lançamentos financeiros',
      'Envio rápido de lembretes personalizados pelo WhatsApp na agenda',
      'Cadastro, edição e exclusão de profissionais com ajuste de comissão'
    ]
  },
  {
    version: 'v1.0.0',
    date: '01/12/2026',
    branch: 'main',
    title: 'Lançamento Inicial do Sistema Clínico',
    changes: [
      'Módulos de Dashboard, Agenda, Prontuário com Odontograma FDI, Tabela de Preços e Fluxo de Caixa'
    ]
  }
];
