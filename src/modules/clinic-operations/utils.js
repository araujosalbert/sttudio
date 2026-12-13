export function readOperationsState(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}

export function saveOperationsState(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export function formatTodayPtBr() {
  return new Date().toLocaleDateString('pt-BR');
}
