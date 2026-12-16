/**
 * Aplica neon_schema.sql no banco Neon usando DATABASE_URL.
 * Uso:
 *   1. Defina DATABASE_URL no arquivo .env (local) ou no ambiente.
 *   2. npm run db:migrate
 * O script é idempotente (CREATE TABLE/INDEX IF NOT EXISTS + seeds ON CONFLICT).
 */
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try {
    const envFile = readFileSync(new URL('../.env', import.meta.url), 'utf8');
    for (const line of envFile.split(/\r?\n/)) {
      const match = line.match(/^\s*DATABASE_URL\s*=\s*(.+?)\s*$/);
      if (match) return match[1].replace(/^"|"$/g, '');
    }
  } catch {
    // .env não encontrado — tratado abaixo
  }
  return '';
}

/** Divide o SQL em statements respeitando strings ('...') e blocos $$ ... $$. */
function splitStatements(sqlText) {
  const statements = [];
  let current = '';
  let inSingleQuote = false;
  let inDollarQuote = false;

  for (let i = 0; i < sqlText.length; i++) {
    const ch = sqlText[i];
    const next = sqlText[i + 1] || '';

    if (inDollarQuote) {
      current += ch;
      if (ch === '$' && next === '$') {
        current += next;
        i++;
        inDollarQuote = false;
      }
      continue;
    }
    if (inSingleQuote) {
      current += ch;
      if (ch === "'") {
        if (next === "'") {
          current += next;
          i++;
        } else {
          inSingleQuote = false;
        }
      }
      continue;
    }
    if (ch === '$' && next === '$') {
      inDollarQuote = true;
      current += '$$';
      i++;
      continue;
    }
    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
      continue;
    }
    if (ch === ';') {
      current += ch;
      if (current.trim()) statements.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) statements.push(current.trim());
  return statements.filter((s) => !/^--/.test(s) || s.includes('\n') ? s.replace(/--[^\n]*/g, '').trim().length > 0 : false);
}

const databaseUrl = loadDatabaseUrl();
if (!databaseUrl) {
  console.error('DATABASE_URL não definida. Copie .env.example para .env e preencha com a conexão do Neon.');
  process.exit(1);
}

const schemaPath = new URL('../neon_schema.sql', import.meta.url);
const statements = splitStatements(readFileSync(schemaPath, 'utf8'));
const sql = neon(databaseUrl);

console.log(`Aplicando ${statements.length} statements de neon_schema.sql no Neon...`);
for (let i = 0; i < statements.length; i++) {
  await sql.query(statements[i], []);
  console.log(`  [${i + 1}/${statements.length}] ok`);
}
console.log('Migração concluída: tabelas, índices, triggers e dados iniciais aplicados.');
