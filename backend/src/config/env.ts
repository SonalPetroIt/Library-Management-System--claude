import dotenv from 'dotenv';
import path from 'path';

// Load .env from backend/ or repo root (docker mounts at backend/).
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

function int(name: string, fallback: number): number {
  const v = process.env[name];
  return v ? parseInt(v, 10) : fallback;
}

function bool(name: string, fallback: boolean): boolean {
  const v = process.env[name];
  if (v === undefined) return fallback;
  return v === 'true' || v === '1';
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  port: int('PORT', 4000),
  apiPrefix: process.env.API_PREFIX ?? '/api',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  timezone: process.env.APP_TIMEZONE ?? 'Asia/Kolkata',

  databaseUrl: required('DATABASE_URL', 'postgresql://lms:lms_password@localhost:5432/lms?schema=public'),

  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET', 'dev-access-secret-change-me'),
    refreshSecret: required('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me'),
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL ?? '7d',
  },
  bcryptRounds: int('BCRYPT_ROUNDS', 12),

  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  maxCoverImageBytes: int('MAX_COVER_IMAGE_BYTES', 2 * 1024 * 1024),

  notifications: {
    adapter: process.env.NOTIFICATION_ADAPTER ?? 'console',
    smsAdapter: process.env.SMS_ADAPTER ?? 'console',
    mailFrom: process.env.MAIL_FROM ?? 'LMS <no-reply@library.test>',
    smtp: {
      host: process.env.SMTP_HOST ?? '',
      port: int('SMTP_PORT', 587),
      user: process.env.SMTP_USER ?? '',
      pass: process.env.SMTP_PASS ?? '',
    },
    archiveReportRecipients: (process.env.ARCHIVE_REPORT_RECIPIENTS ?? 'admin@library.test')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  },

  jobs: {
    enabled: bool('ENABLE_JOBS', true),
    archiveCron: process.env.ARCHIVE_JOB_CRON ?? '0 2 * * *',
    overdueCron: process.env.OVERDUE_JOB_CRON ?? '0 6 * * *',
  },
};
