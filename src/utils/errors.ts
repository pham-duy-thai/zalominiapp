export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function assert(
  condition: unknown,
  status: number,
  code: string,
  message: string,
): asserts condition {
  if (!condition) throw new ApiError(status, code, message);
}
export function found<T>(value: T | null | undefined): T {
  assert(value, 404, 'NOT_FOUND', 'Resource not found');
  return value;
}
