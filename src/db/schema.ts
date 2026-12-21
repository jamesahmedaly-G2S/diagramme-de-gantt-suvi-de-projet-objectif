import { sqliteTable, text, integer, real, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;
const ts = (name: string) => integer(name, { mode: 'timestamp_ms' });

// ───────────── Tables de Better Auth (comptes, sessions, double authentification, rôles) ─────────────
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: ts('created_at').notNull().default(now),
  updatedAt: ts('updated_at').notNull().default(now),
  // plugin admin
  role: text('role'),
  banned: integer('banned', { mode: 'boolean' }).default(false),
  banReason: text('ban_reason'),
  banExpires: ts('ban_expires'),
  // plugin two-factor
  twoFactorEnabled: integer('two_factor_enabled', { mode: 'boolean' }).default(false),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: ts('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: ts('created_at').notNull().default(now),
  updatedAt: ts('updated_at').notNull().default(now),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  impersonatedBy: text('impersonated_by'),
}, t => [index('session_user_idx').on(t.userId)]);

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: ts('access_token_expires_at'),
  refreshTokenExpiresAt: ts('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: ts('created_at').notNull().default(now),
  updatedAt: ts('updated_at').notNull().default(now),
}, t => [index('account_user_idx').on(t.userId)]);

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: ts('expires_at').notNull(),
  createdAt: ts('created_at').notNull().default(now),
  updatedAt: ts('updated_at').notNull().default(now),
}, t => [index('verification_identifier_idx').on(t.identifier)]);

export const twoFactor = sqliteTable('two_factor', {
  id: text('id').primaryKey(),
  secret: text('secret').notNull(),
  backupCodes: text('backup_codes').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  verified: integer('verified', { mode: 'boolean' }).default(true),
  failedVerificationCount: integer('failed_verification_count').default(0),
  lockedUntil: ts('locked_until'),
}, t => [index('two_factor_secret_idx').on(t.secret), index('two_factor_user_idx').on(t.userId)]);

// ───────────── Données du projet ─────────────
// Participants du projet ; un participant peut être relié à un compte (userId) ou non (ex. « Équipe G2S »)
export const participant = sqliteTable('participant', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  position: integer('position').notNull().default(0),
  createdAt: ts('created_at').notNull().default(now),
}, t => [uniqueIndex('participant_user_idx').on(t.userId)]);

// Ordre d'affichage des grandes étapes
export const stage = sqliteTable('stage', {
  name: text('name').primaryKey(),
  position: integer('position').notNull(),
});

// Tâches : participants, dépendances, morceaux de dates et détail stockés en JSON (listes courtes, lues ensemble)
export const task = sqliteTable('task', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  epic: text('epic').notNull(),
  theme: text('theme'),
  subtheme: text('subtheme'),
  status: text('status', { enum: ['todo', 'in_progress', 'done'] }).notNull().default('todo'),
  flux: text('flux'),
  priority: text('priority'),
  phase: text('phase'),
  issueNum: text('issue_num'),
  special: text('special'),
  assignees: text('assignees', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),   // ids de participants
  deps: text('deps', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),             // ids de tâches
  segments: text('segments', { mode: 'json' }).$type<[string, string][]>().notNull().default(sql`'[]'`),
  notes: text('notes', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  position: real('position').notNull().default(0),
  updatedAt: ts('updated_at').notNull().default(now),
  updatedBy: text('updated_by'),
});

// Jours off : participantId vide = toute l'équipe
export const offDay = sqliteTable('off_day', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(),
  participantId: text('participant_id').references(() => participant.id, { onDelete: 'cascade' }),
}, t => [index('off_day_date_idx').on(t.date)]);

export const setting = sqliteTable('setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const report = sqliteTable('report', {
  id: text('id').primaryKey(),
  date: text('date').notNull(),
  title: text('title').notNull(),
  participants: text('participants', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),   // ids de participants
  tasks: text('tasks', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  content: text('content', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  createdBy: text('created_by'),
  updatedAt: ts('updated_at').notNull().default(now),
  updatedBy: text('updated_by'),
});
