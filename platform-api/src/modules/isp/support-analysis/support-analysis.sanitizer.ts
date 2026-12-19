const SECRET_FIELD = /(?:senha|password|token|secret|credential|credencial|authorization|api[_-]?key|access[_-]?key)/i;

/** Preserve IXC text and operational details while removing credentials only. */
export function sanitizeIxcText(value: string): string {
  return value
    .replace(/\b(senha|password|token|secret|credential|credencial|authorization|api[_-]?key|access[_-]?key)\s*[:=]\s*[^\s,;]+/gi, '$1: [credencial removida]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [credencial removida]')
    .replace(/\bBasic\s+[A-Za-z0-9+/=]{16,}/gi, 'Basic [credencial removida]')
    .replace(/\b\d+:[A-Fa-f0-9]{24,}\b/g, '[credencial removida]');
}

/** Keep every IXC field returned by the read endpoint, masking secret fields by name. */
export function sanitizeIxcSourceFields(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitizeValue(item, key)]));
}

function sanitizeValue(value: unknown, key: string): unknown {
  if (SECRET_FIELD.test(key)) return value === null || value === '' ? value : '[credencial removida]';
  if (typeof value === 'string') return sanitizeIxcText(value);
  if (Array.isArray(value)) return value.map((item) => sanitizeValue(item, key));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([childKey, child]) => [childKey, sanitizeValue(child, childKey)]));
  }
  return value;
}
