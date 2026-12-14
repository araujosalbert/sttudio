export function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function extractDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

export function matchesPatientByNameOrCpf(patient, rawQuery) {
  if (!patient) return false;
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return true;

  const normalizedQuery = normalizeSearchText(trimmed);
  const normalizedName = normalizeSearchText(patient.name);
  if (normalizedName.includes(normalizedQuery)) return true;

  const lowerQuery = trimmed.toLowerCase();
  if (patient.cpf && String(patient.cpf).toLowerCase().includes(lowerQuery)) return true;

  const queryDigits = extractDigits(trimmed);
  if (queryDigits.length > 0) {
    const cpfDigits = extractDigits(patient.cpf);
    if (cpfDigits && cpfDigits.includes(queryDigits)) return true;

    const phoneDigits = extractDigits(patient.phone);
    if (phoneDigits && phoneDigits.includes(queryDigits)) return true;
  }

  return false;
}
