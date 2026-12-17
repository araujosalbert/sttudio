# Sttudio

Sistema de gestão odontológica com backend Express + Drizzle ORM conectado ao
**Supabase (PostgreSQL)**.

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
npm run start
```

## Banco de dados — Supabase (PostgreSQL)

1. Crie um projeto no [Supabase](https://supabase.com/dashboard).
2. Abra **SQL Editor → New query**, cole todo o conteúdo de
   [`supabase_schema.sql`](./supabase_schema.sql) e clique em **Run**.
   O script cria as 17 tabelas, índices, triggers de `updated_at`, habilita RLS
   (sem políticas públicas) e insere a clínica inicial `sttudio`.
3. Em **Project Settings → Database → Connection string**, copie a URI
   (pooler, porta `6543`) e preencha o `.env` (baseado em `.env.example`):

   ```env
   DATABASE_URL=postgresql://postgres.<project-ref>:<senha>@aws-0-<regiao>.pooler.supabase.com:6543/postgres?sslmode=require
   INITIAL_ADMIN_PASSWORD=sua-senha-admin
   ```

4. No primeiro login, o sistema cria automaticamente o usuário administrador
   `sttudiosorriso@gmail.com` com a senha definida em `INITIAL_ADMIN_PASSWORD`
   (apenas quando a tabela `clinic_users` está vazia).

O navegador não acessa o banco diretamente: toda leitura/escrita passa pelas
rotas `/api` do servidor Express (`server.ts`), que usa `DATABASE_URL` via
Drizzle + `pg` **somente no servidor**. A RLS fica habilitada sem políticas
públicas, então a chave anônima do Supabase não consegue ler nem gravar tabelas.

### Tabelas criadas

`users`, `clinics`, `dentists`, `clinic_users`, `procedures`, `patients`,
`patient_evolutions`, `patient_budgets`, `patient_attachments`, `appointments`,
`transactions`, `fixed_costs`, `paid_commissions`, `document_templates`,
`issued_documents`, `audit_logs` e `clinic_sessions`.
