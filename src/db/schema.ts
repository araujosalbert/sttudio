import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface LgpdAcceptance {
  accepted: boolean;
  acceptedAt: string | null;
  acceptedBy: string | null;
  version: string;
}

export interface BudgetItemJson {
  id?: string;
  procedureId?: string;
  name: string;
  tooth?: string;
  qty: number;
  unitPrice: number;
}

// 1. Authenticated Accounts (Firebase Auth UID mapping)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 2. Clinics (Root workspace settings & LGPD)
export const clinics = pgTable('clinics', {
  id: text('id').primaryKey(),
  clinicName: text('clinic_name').notNull().default('Sttudio Sorriso'),
  clinicEmail: text('clinic_email').notNull().default('sttudiosorriso@gmail.com'),
  ownerUid: text('owner_uid').references(() => users.uid, { onDelete: 'set null' }),
  lgpdAcceptance: jsonb('lgpd_acceptance')
    .$type<LgpdAcceptance>()
    .notNull()
    .default({ accepted: false, acceptedAt: null, acceptedBy: null, version: 'v1.0.0' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 3. Dentists / Professionals
export const dentists = pgTable(
  'dentists',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    cro: text('cro').notNull().default(''),
    specialty: text('specialty').notNull().default('Clínica Geral'),
    color: text('color').notNull().default('wine'),
    commissionRate: numeric('commission_rate', { precision: 5, scale: 2 }).notNull().default('40.00'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_dentists_clinic').on(table.clinicId)]
);

// 4. Clinic Operators & Access PINs
export const clinicUsers = pgTable(
  'clinic_users',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    email: text('email').notNull().default(''),
    code: text('code').notNull().default(''),
    role: text('role').notNull().default('Operador'),
    modules: jsonb('modules').$type<string[]>().notNull().default(['dashboard']),
    active: boolean('active').notNull().default(true),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_clinic_users_clinic_code').on(table.clinicId, table.code)]
);

// 5. Procedures & Pricing Catalog
export const procedures = pgTable(
  'procedures',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    specialty: text('specialty').notNull().default('Clínica Geral'),
    duration: integer('duration').notNull().default(30),
    price: numeric('price', { precision: 12, scale: 2 }).notNull().default('0.00'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_procedures_clinic').on(table.clinicId)]
);

// 6. Patients & Base Clinical Record
export const patients = pgTable(
  'patients',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    cpf: text('cpf').notNull().default(''),
    phone: text('phone').notNull().default(''),
    birthDate: text('birth_date').notNull().default(''),
    email: text('email').notNull().default(''),
    alerts: jsonb('alerts').$type<string[]>().notNull().default([]),
    lastVisit: text('last_visit').notNull().default(''),
    nextReturn: text('next_return').notNull().default(''),
    customPrices: jsonb('custom_prices').$type<Record<string, number>>().notNull().default({}),
    anamnesis: jsonb('anamnesis').$type<Record<string, unknown>>().notNull().default({}),
    odontogram: jsonb('odontogram').$type<Record<string, string>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_patients_clinic').on(table.clinicId),
    index('idx_patients_clinic_cpf').on(table.clinicId, table.cpf),
  ]
);

// 7. Patient Clinical Evolutions
export const patientEvolutions = pgTable(
  'patient_evolutions',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    patientId: text('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    dentistId: text('dentist_id').notNull().default(''),
    dentist: text('dentist').notNull().default(''),
    procedure: text('procedure').notNull(),
    chargedValue: numeric('charged_value', { precision: 12, scale: 2 }).notNull().default('0.00'),
    notes: text('notes').notNull().default(''),
    signatureDataUrl: text('signature_data_url'),
    signedAt: text('signed_at'),
    signedBy: text('signed_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_evolutions_patient').on(table.patientId)]
);

// 8. Patient Budgets & Treatment Plans
export const patientBudgets = pgTable(
  'patient_budgets',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    patientId: text('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    dentistId: text('dentist_id').notNull().default(''),
    date: text('date').notNull(),
    status: text('status').notNull().default('Em Aberto'),
    discount: numeric('discount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    closedAmount: numeric('closed_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    items: jsonb('items').$type<BudgetItemJson[]>().notNull().default([]),
    authorizationSignatureUrl: text('authorization_signature_url'),
    authorizedAt: text('authorized_at'),
    authorizedBy: text('authorized_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_budgets_patient').on(table.patientId)]
);

// 9. Patient Attachments & Radiographs
export const patientAttachments = pgTable(
  'patient_attachments',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    patientId: text('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category').notNull().default('Radiografia'),
    date: text('date').notNull().default(''),
    size: text('size').notNull().default(''),
    type: text('type').notNull().default('image/png'),
    url: text('url').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_attachments_patient').on(table.patientId)]
);

// 10. Appointments
export const appointments = pgTable(
  'appointments',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    time: text('time').notNull(),
    duration: integer('duration').notNull().default(45),
    patientId: text('patient_id').notNull(),
    patientName: text('patient_name').notNull(),
    dentistId: text('dentist_id').notNull().default(''),
    procedureId: text('procedure_id').notNull().default(''),
    procedureName: text('procedure_name').notNull().default(''),
    status: text('status').notNull().default('Agendado'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_appointments_clinic_date').on(table.clinicId, table.date)]
);

// 11. Financial Transactions
export const transactions = pgTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    monthKey: text('month_key').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull().default('Outros'),
    type: text('type').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    status: text('status').notNull().default('Pago'),
    method: text('method').notNull().default('PIX'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_transactions_clinic_month').on(table.clinicId, table.monthKey)]
);

// 12. Monthly Fixed Costs
export const fixedCosts = pgTable(
  'fixed_costs',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category').notNull().default('Outros'),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_fixed_costs_clinic').on(table.clinicId)]
);

// 13. Paid Commissions
export const paidCommissions = pgTable(
  'paid_commissions',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    dentistId: text('dentist_id').notNull(),
    monthKey: text('month_key').notNull(),
    paidAt: text('paid_at').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_paid_commissions_clinic').on(table.clinicId)]
);

// 14. Document Templates (Letterhead)
export const documentTemplates = pgTable(
  'document_templates',
  {
    id: text('id').primaryKey(),
    clinicId: text('clinic_id')
      .notNull()
      .default('sttudio')
      .references(() => clinics.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category').notNull().default('Personalizado'),
    docTitle: text('doc_title').notNull().default(''),
    includePatientSig: boolean('include_patient_sig').notNull().default(false),
    includeDentistLine: boolean('include_dentist_line').notNull().default(true),
    bodyHtml: text('body_html').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_document_templates_clinic').on(table.clinicId)]
);

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  ownedClinics: many(clinics),
}));

export const clinicsRelations = relations(clinics, ({ one, many }) => ({
  owner: one(users, {
    fields: [clinics.ownerUid],
    references: [users.uid],
  }),
  dentists: many(dentists),
  clinicUsers: many(clinicUsers),
  procedures: many(procedures),
  patients: many(patients),
  appointments: many(appointments),
  transactions: many(transactions),
  fixedCosts: many(fixedCosts),
  paidCommissions: many(paidCommissions),
  documentTemplates: many(documentTemplates),
}));

export const patientsRelations = relations(patients, ({ one, many }) => ({
  clinic: one(clinics, {
    fields: [patients.clinicId],
    references: [clinics.id],
  }),
  evolutions: many(patientEvolutions),
  budgets: many(patientBudgets),
  attachments: many(patientAttachments),
}));

export const patientEvolutionsRelations = relations(patientEvolutions, ({ one }) => ({
  clinic: one(clinics, {
    fields: [patientEvolutions.clinicId],
    references: [clinics.id],
  }),
  patient: one(patients, {
    fields: [patientEvolutions.patientId],
    references: [patients.id],
  }),
}));

export const patientBudgetsRelations = relations(patientBudgets, ({ one }) => ({
  clinic: one(clinics, {
    fields: [patientBudgets.clinicId],
    references: [clinics.id],
  }),
  patient: one(patients, {
    fields: [patientBudgets.patientId],
    references: [patients.id],
  }),
}));

export const patientAttachmentsRelations = relations(patientAttachments, ({ one }) => ({
  clinic: one(clinics, {
    fields: [patientAttachments.clinicId],
    references: [clinics.id],
  }),
  patient: one(patients, {
    fields: [patientAttachments.patientId],
    references: [patients.id],
  }),
}));
