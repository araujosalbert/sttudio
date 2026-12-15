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

## Armazenamento & Supabase

O sistema opera localmente no navegador (`localStorage` e `sessionStorage`) e suporta conexão direta ao **Supabase (PostgreSQL)**:

1. Acesse seu projeto no Supabase e abra o **SQL Editor**.
2. Cole e execute o script do arquivo `supabase_schema.sql`.
3. Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no arquivo `.env` (veja `.env.example`).

