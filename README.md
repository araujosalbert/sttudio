# Sttudio

Sistema de gestão odontológica conectado ao **SuperDB** (projeto `sttudio` em [app.superdb.com.br](https://app.superdb.com.br/projects)).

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

## Banco de dados — SuperDB (PostgreSQL)

1. Crie o projeto `sttudio` no [SuperDB](https://app.superdb.com.br/projects).
2. Abra o **SQL Editor** do projeto no SuperDB, copie e execute todo o conteúdo de [`superdb_schema.sql`](./superdb_schema.sql).
3. Obtenha a URL do projeto e a chave Anônima pública (Anon Key) em Settings/API e configure no arquivo `.env` (baseado em `.env.example`):
   ```env
   VITE_SUPERDB_URL=https://seu-projeto.superdb.com.br
   VITE_SUPERDB_ANON_KEY=sua-chave-anon-publica
   ```
4. Se o `.env` ainda não estiver preenchido, o sistema opera de forma resiliente em modo local (`localStorage`), mantendo os dados preservados no navegador.
