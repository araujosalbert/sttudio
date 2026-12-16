# Sttudio

Sistema de gestão odontológica conectado diretamente ao **Firebase Firestore** (projeto `sttudio`).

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

## Banco de dados — Firebase Firestore

O sistema sincroniza diretamente com o Cloud Firestore no projeto provisionado (`gen-lang-client-0632247840`), banco `ai-studio-sttudio-7a1e7ca7-0a84-4911-b4ea-a06dcf752c09`.

### Coleções do Firestore:
- `clinics/sttudio`: Documento principal da clínica (LGPD, informações)
- `clinics/sttudio/clinic_users`: Usuários e códigos de acesso PIN (`6945` e `5665`)
- `clinics/sttudio/dentists`: Dentistas e profissionais da clínica
- `clinics/sttudio/procedures`: Tabela de procedimentos e preços
- `clinics/sttudio/patients`: Pacientes, prontuário, odontograma e evoluções
- `clinics/sttudio/appointments`: Agenda inteligente
- `clinics/sttudio/transactions`: Livro caixa e movimentações financeiras
- `clinics/sttudio/fixed_costs`: Custos fixos mensais
- `clinics/sttudio/document_templates`: Papel timbrado e modelos
