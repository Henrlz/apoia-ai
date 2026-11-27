import { z } from 'zod';

const email = z
  .string({ required_error: 'Informe o e-mail' })
  .trim()
  .toLowerCase()
  .max(120, 'E-mail muito longo')
  .email('E-mail inválido');

export const registerSchema = z.object({
  name: z
    .string({ required_error: 'Informe o nome' })
    .trim()
    .min(2, 'O nome precisa ter pelo menos 2 caracteres')
    .max(80, 'O nome pode ter no máximo 80 caracteres'),
  email,
  password: z
    .string({ required_error: 'Informe a senha' })
    .min(8, 'A senha precisa ter pelo menos 8 caracteres')
    // bcrypt considera apenas os primeiros 72 bytes.
    .max(72, 'A senha pode ter no máximo 72 caracteres')
    .regex(/[A-Za-z]/, 'A senha precisa ter pelo menos uma letra')
    .regex(/\d/, 'A senha precisa ter pelo menos um número'),
});

export const loginSchema = z.object({
  email,
  password: z.string({ required_error: 'Informe a senha' }).min(1, 'Informe a senha').max(72),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
