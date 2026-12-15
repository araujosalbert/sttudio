import { CLINIC_INFO } from '../constants/versioning.js';

export const MODULE_ROUTES = {
  dashboard: { path: '/dashboard', title: 'Dashboard' },
  agenda: { path: '/agenda', title: 'Agenda Inteligente' },
  patients: { path: '/pacientes', title: 'Pacientes & Prontuário' },
  operations: { path: '/documentos', title: 'Papel Timbrado & Docs' },
  prices: { path: '/precos', title: 'Tabela de Preços' },
  finance: { path: '/financeiro', title: 'Financeiro & Custos' },
  commissions: { path: '/comissoes', title: 'Comissões & Equipe' },
  users: { path: '/usuarios', title: 'Usuários & Acessos' },
  lgpd: { path: '/lgpd', title: 'LGPD & Privacidade' }
};

const PATH_ALIASES = {
  '': 'dashboard',
  '/': 'dashboard',
  '/dashboard': 'dashboard',
  '/agenda': 'agenda',
  '/pacientes': 'patients',
  '/patients': 'patients',
  '/documentos': 'operations',
  '/operacoes': 'operations',
  '/operations': 'operations',
  '/precos': 'prices',
  '/prices': 'prices',
  '/financeiro': 'finance',
  '/finance': 'finance',
  '/comissoes': 'commissions',
  '/commissions': 'commissions',
  '/usuarios': 'users',
  '/users': 'users',
  '/lgpd': 'lgpd'
};

export function resolveSafeTab(requestedTab, allowedModules) {
  const validTab = MODULE_ROUTES[requestedTab] ? requestedTab : 'dashboard';
  if (Array.isArray(allowedModules) && allowedModules.length > 0 && !allowedModules.includes(validTab)) {
    return allowedModules[0];
  }
  return validTab;
}

export function resolveRouteFromLocation(pathname = '/', allowedModules) {
  const normalized = String(pathname || '/')
    .replace(/\/+$/, '')
    .toLowerCase() || '/';

  if (normalized.startsWith('/pacientes/')) {
    const rawId = pathname.slice('/pacientes/'.length).split('/')[0];
    const tab = resolveSafeTab('patients', allowedModules);
    return {
      tab,
      patientId: tab === 'patients' && rawId ? decodeURIComponent(rawId) : null
    };
  }

  const matchedTab = PATH_ALIASES[normalized] || 'dashboard';
  return {
    tab: resolveSafeTab(matchedTab, allowedModules),
    patientId: null
  };
}

export function getRoutePath(tab, patientId = null) {
  const route = MODULE_ROUTES[tab] || MODULE_ROUTES.dashboard;
  if (tab === 'patients' && patientId) {
    return `${route.path}/${encodeURIComponent(patientId)}`;
  }
  return route.path;
}

export function syncDocumentTitle(tab, isAuthenticated = false) {
  if (typeof document === 'undefined') return;
  if (!isAuthenticated) {
    document.title = `${CLINIC_INFO.name} | Gestão Odontológica`;
    return;
  }
  const route = MODULE_ROUTES[tab] || MODULE_ROUTES.dashboard;
  document.title = `${route.title} | ${CLINIC_INFO.name}`;
}
