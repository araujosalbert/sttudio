# Sttudio Sorriso

Sistema de gestão odontológica desenvolvido com React e Vite.

## Requisitos

- Node.js 20.19+ ou 22.12+
- npm

## Configuração

Defina no ambiente de implantação:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Use apenas a chave pública/anon do Supabase no frontend. Nunca exponha a `service_role` no navegador.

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

## Persistência

O repositório foi preparado para usar Supabase como único banco de dados. Até a implementação e validação do adaptador Supabase, o estado atual do aplicativo ainda utiliza armazenamento local do navegador (`localStorage`); os dados locais não são sincronizados entre usuários ou dispositivos.
