import type { AppErrorOptions } from '../types/domain.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(options: AppErrorOptions) {
    super(options.message);
    this.name = 'AppError';
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details;
    Error.captureStackTrace?.(this, this.constructor);
  }

  static badRequest(code: string, message: string, details?: unknown): AppError {
    return new AppError({ statusCode: 400, code, message, details });
  }

  static notFound(code: string, message: string): AppError {
    return new AppError({ statusCode: 404, code, message });
  }

  static conflict(code: string, message: string, details?: unknown): AppError {
    return new AppError({ statusCode: 409, code, message, details });
  }

  static unprocessable(code: string, message: string, details?: unknown): AppError {
    return new AppError({ statusCode: 422, code, message, details });
  }
}
