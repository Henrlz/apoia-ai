/**
 * Erro de negócio com status HTTP e código estável.
 * O `code` é pensado para o front-end tomar decisões; a `message` é exibida ao usuário.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
