# OdontoFlow Pro

Sistema de gestão para clínica odontológica, recriado a partir do código fornecido.

## Requisitos

- Node.js 20.19+ ou 22.12+
- npm

## Executar localmente

```bash
npm install
npm run dev
```

Para gerar a versão de produção:

```bash
npm run build
npm run preview
```

## Funcionalidades incluídas

- Painel de gestão com indicadores
- Agenda de consultas e fluxo de atendimento
- Cadastro e prontuário de pacientes
- Anamnese e assinatura digital
- Odontograma e plano de tratamento
- Orçamentos e procedimentos
- Lançamentos e relatórios financeiros
- Persistência local dos dados no navegador

> Os dados de demonstração ficam no navegador via `localStorage`; esta versão não usa servidor ou banco de dados compartilhado.
