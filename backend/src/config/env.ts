import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

/** Campos de texto vazios no .env (ex.: `TOKEN=`) são tratados como ausentes. */
const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== '' ? value.trim() : undefined));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3333),
    DATABASE_PATH: z.string().min(1).default('./data/apoia-ai.db'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres'),
    JWT_EXPIRES_IN: z.string().default('8h'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    STATIC_DIR: optionalString,

    PAYMENT_GATEWAY: z.enum(['juntosefaz', 'mock']).default('mock'),
    JUNTOSEFAZ_API_URL: z.string().url().default('https://www.juntosefaz.com.br/gateway/api/v1'),
    JUNTOSEFAZ_API_TOKEN: optionalString,
    JUNTOSEFAZ_WEBHOOK_SECRET: optionalString,
    JUNTOSEFAZ_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),

    ALLOW_PAYMENT_SIMULATION: booleanString.default('true'),
  })
  .superRefine((env, ctx) => {
    if (env.PAYMENT_GATEWAY === 'juntosefaz' && !env.JUNTOSEFAZ_API_TOKEN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JUNTOSEFAZ_API_TOKEN'],
        message: 'obrigatório quando PAYMENT_GATEWAY=juntosefaz',
      });
    }
  });

export type Config = z.infer<typeof envSchema>;

/** Valida as variáveis de ambiente na inicialização: a API não sobe com configuração inválida. */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Variáveis de ambiente inválidas:\n${issues}`);
  }
  return result.data;
}
