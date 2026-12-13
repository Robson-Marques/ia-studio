// Helpers puros compartilhados pelas tools ISP. Primeira etapa do split do
// isp-tools.ts (900 linhas) — nesta release só o que é puro e sem dependência
// é movido. O split por-tool (um arquivo por tool, cada um com sua
// registration) fica como v0.13.31, pra ser atacado com cuidado e teste
// individual por tool.

/**
 * Lê `args[field]` como string não-vazia, ou lança erro padronizado.
 * Usado como validador defensivo no começo de cada handler de tool.
 */
export function asString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Parâmetro "${field}" obrigatório.`);
  }
  return value.trim();
}
