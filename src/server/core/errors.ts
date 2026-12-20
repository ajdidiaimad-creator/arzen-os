export class AppError extends Error {
  constructor(public code: string, message: string, public status = 400, public details?: unknown) {
    super(message);
  }
}
export const forbidden = (msg = 'غير مسموح') => new AppError('forbidden', msg, 403);
export const notFound = (what = 'العنصر') => new AppError('not_found', `${what} غير موجود`, 404);
export const conflict = (code: string, msg: string, details?: unknown) => new AppError(code, msg, 409, details);
export const invalid = (code: string, msg: string, details?: unknown) => new AppError(code, msg, 422, details);
