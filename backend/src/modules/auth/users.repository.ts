import type { Database } from '../../db/database.js';

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
}

export class UsersRepository {
  constructor(private readonly db: Database) {}

  findByEmail(email: string): UserRow | undefined {
    return this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;
  }

  findById(id: number): UserRow | undefined {
    return this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
  }

  create(input: { name: string; email: string; passwordHash: string }): UserRow {
    const result = this.db
      .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
      .run(input.name, input.email, input.passwordHash);
    return this.findById(Number(result.lastInsertRowid)) as UserRow;
  }
}
