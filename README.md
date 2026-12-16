# Sttudio Sorriso

Sistema de gestão odontológica desenvolvido com React e Vite.

## Requisitos

- Node.js 20.19+ ou 22.12+
- npm

## Desenvolvimento

```bash
npm install
npm run dev
```

## Produção

```bash
npm run build
npm run preview
```

## Banco de dados — Neon (PostgreSQL)

O sistema sincroniza os dados em um projeto **Neon** chamado `sttudio`
(região `sa-east-1`). O navegador **nunca** acessa o banco diretamente:
toda leitura/escrita passa pelas funções serverless em `/api`
(`workspace`, `op`, `mark-used`, `health`), que usam `DATABASE_URL`
**somente no servidor**. Sem `DATABASE_URL`, o app continua funcionando
em modo local (`localStorage`) e mostra um aviso de sincronização.

### 1. Criar as tabelas

O schema completo (13 tabelas: clínicas, dentistas, usuários,
procedimentos, pacientes, evoluções, orçamentos, anexos, agenda,
transações, custos fixos, comissões e modelos de documentos) está em
[`neon_schema.sql`](./neon_schema.sql). Para aplicar em um projeto Neon:

```bash
cp .env.example .env   # preencha DATABASE_URL com a connection string do Neon
npm run db:migrate
```

`DATABASE_URL` deve ser a connection string **pooled** do Neon
(`...-pooler....neon.tech`). Nunca commite o `.env` real e nunca exponha
essa variável com prefixo `VITE_`.

### 2. Variáveis de ambiente

| Variável | Onde | Descrição |
| --- | --- | --- |
| `DATABASE_URL` | servidor (`.env` local / Vercel) | Conexão PostgreSQL do Neon |
| `VITE_NEON_API_ENABLED` | navegador (build) | `true` (padrão) sincroniza com `/api`; `false` roda 100% offline |

### 3. Deploy na Vercel (produção)

1. Cadastre `DATABASE_URL` em **Settings → Environment Variables**
   (Production, Preview e Development) com a connection string do Neon.
2. Faça push para a branch `main` — a Vercel faz o deploy do frontend
   estático e das funções em `/api` automaticamente.
3. Confira `https://sttudio.vercel.app/api/health` — deve retornar
   `{"ok":true,"database":"neon",...}`.

> O arquivo `supabase_schema.sql` é legado (migração anterior para o
> Supabase) e não é mais usado pelo sistema.
