# Sttudio

Sistema de gestão odontológica com persistência centralizada no **SuperDB** (API compatível com Supabase/PostgREST).

## Stack de dados

- Frontend: React + Vite.
- Banco: PostgreSQL hospedado no SuperDB.
- Acesso aos dados: `@supabase/supabase-js` apontando para a URL do SuperDB.
- Operações de workspace, pacientes, prontuários, agenda, procedimentos, financeiro, comissões e modelos de documentos são executadas pelo adaptador `src/lib/clinicSuperdb.js`.
- A fila local guarda somente operações ainda não sincronizadas para permitir nova tentativa quando a conexão retornar.
- As antigas rotas serverless conectadas ao Neon foram removidas. Não é necessário configurar `DATABASE_URL`.

## Configuração

Requisitos: Node.js 20.19+ ou 22.12+ e npm.

1. Crie ou selecione o projeto do Sttudio no painel SuperDB.
2. Execute o arquivo [superdb_schema.sql](./superdb_schema.sql) no SQL Editor do projeto para criar as tabelas e índices esperados pelo aplicativo.
3. Em Settings/API no SuperDB, copie a URL do projeto e a chave pública compatível com Supabase.
4. Configure no ambiente local (arquivo `.env`) e nos ambientes Preview e Production do Vercel:

   ```env
   VITE_SUPERDB_URL=https://seu-projeto.superdb.com.br
   VITE_SUPERDB_ANON_KEY=sua-chave-publica
   ```

5. Faça um novo build/deploy para que as variáveis `VITE_*` sejam incorporadas ao bundle.

O aplicativo agora exige que o SuperDB esteja configurado. Sem as duas variáveis, o carregamento do workspace e as operações de gravação exibem erro em vez de aparentar uma sincronização bem-sucedida em armazenamento local.

## Desenvolvimento e produção

```bash
npm install
npm run dev
```

```bash
npm run lint
npm run build
npm run preview
```

## Segurança — atenção antes de usar dados reais

O esquema atual contém políticas RLS permissivas (`USING (true)`) e o aplicativo ainda autentica operadores por PIN próprio, sem validar uma sessão do Supabase Auth. Portanto, a chave pública no navegador, combinada com essas políticas, não deve ser considerada uma barreira de acesso a prontuários, dados pessoais ou financeiros.

Antes de cadastrar pacientes reais, é necessário substituir essas políticas por autorização efetiva por usuário/empresa e mover a validação do PIN para um backend confiável (por exemplo, uma Edge Function) ou integrar o login ao Supabase Auth. Nunca coloque uma chave `service_role` ou segredo equivalente em variável `VITE_*` ou no frontend.

## Observação

Este repositório contém apenas o código de integração. A URL/chave do projeto e a execução do SQL são configurações externas que precisam estar presentes no painel SuperDB/Vercel.
