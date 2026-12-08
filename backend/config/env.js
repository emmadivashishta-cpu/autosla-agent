import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  FRONTEND_URL: z.string().optional().default(''),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/autosla'),
  GEMINI_API_KEY: z.string().optional().default(''),
  JWT_SECRET: z.string().min(16).optional(),
  JWT_EXPIRES_IN: z.string().default('8h'),
  ALLOW_DEMO_AUTH: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v !== 'false'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default('AutoSLA Alerts <alerts@autosla.dev>'),
  MANAGER_ALERT_EMAIL: z.string().optional().default('emmadivashishta@gmail.com'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;

if (data.NODE_ENV === 'production' && !data.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET must be set in production.');
  process.exit(1);
}

if (!data.JWT_SECRET) {
  console.warn('[AutoSLA] Warning: JWT_SECRET not set in .env; using ephemeral dev secret.');
}

export const env = {
  ...data,
  JWT_SECRET: data.JWT_SECRET || 'autosla-local-dev-secret-change-in-prod-2026',
};
