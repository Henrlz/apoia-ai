import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from '../../errors.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import type { UserRow, UsersRepository } from './users.repository.js';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
}

export interface AuthResult {
  token: string;
  user: AuthUser;
}

const BCRYPT_ROUNDS = 10;
// Hash de uma senha qualquer, usado para que o login de um e-mail inexistente
// leve o mesmo tempo que o de um e-mail existente (evita enumeração de usuários).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', BCRYPT_ROUNDS);

export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly jwtSecret: string,
    private readonly jwtExpiresIn: string,
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    if (this.users.findByEmail(input.email)) {
      throw new AppError(409, 'email_in_use', 'Já existe uma conta com este e-mail');
    }
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const user = this.users.create({ name: input.name, email: input.email, passwordHash });
    return this.buildResult(user);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const user = this.users.findByEmail(input.email);
    const valid = await bcrypt.compare(input.password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !valid) {
      throw new AppError(401, 'invalid_credentials', 'E-mail ou senha incorretos');
    }
    return this.buildResult(user);
  }

  verifyToken(token: string): AuthUser {
    try {
      const payload = jwt.verify(token, this.jwtSecret, { algorithms: ['HS256'] });
      if (typeof payload !== 'object' || typeof payload.sub !== 'string') throw new Error('payload inválido');
      const user = this.users.findById(Number(payload.sub));
      if (!user) throw new Error('usuário não existe mais');
      return toAuthUser(user);
    } catch {
      throw new AppError(401, 'invalid_token', 'Sessão expirada ou inválida. Faça login novamente.');
    }
  }

  private buildResult(user: UserRow): AuthResult {
    const token = jwt.sign({}, this.jwtSecret, {
      algorithm: 'HS256',
      subject: String(user.id),
      expiresIn: this.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    });
    return { token, user: toAuthUser(user) };
  }
}

function toAuthUser(user: UserRow): AuthUser {
  return { id: user.id, name: user.name, email: user.email };
}
