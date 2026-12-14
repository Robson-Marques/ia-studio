// Transporte HTTP do provider IXC. Todas as funções recebem o contexto e o
// token explicitamente; nenhuma depende do estado de IxcProvider.
import { BadRequestException } from '@nestjs/common';
import type { ProviderContext } from '../../../../../shared/integration/provider.interface';
import { httpRequest } from '../../../../../shared/integration/http.util';
import {
  basicAuthHeader,
  extractRegistros,
  isValidIxcToken,
  ixcErrorMessage,
  redactRow,
} from '../ixc.helpers';
import type { IxcListParams } from '../ixc.helpers';

/** Monta a URL base da API a partir da conexão IXC configurada. */
export function ixcBaseUrl(ctx: ProviderContext): string {
  const config = (ctx.connection.config ?? {}) as Record<string, unknown>;
  const raw = typeof config['base_url'] === 'string' ? config['base_url'] : '';
  if (!raw) throw new BadRequestException('Conexão IXC sem URL configurada.');
  const host = raw.trim().replace(/\/+$/, '').replace(/\/webservice\/v1$/i, '');
  return `${host}/webservice/v1`;
}

/** Lê o segredo e valida o formato `id:chave` esperado pelo IXC. */
export async function ixcToken(ctx: ProviderContext): Promise<string> {
  const token = await ctx.secrets.get('token');
  if (!token) throw new BadRequestException('Token do IXC ausente no Cofre de Segredos.');
  if (!isValidIxcToken(token)) {
    throw new BadRequestException('Token do IXC inválido: use o formato "id:chave" (ex.: 7:ca9baa3b...), copiado do IXC.');
  }
  return token.trim();
}

/** Converte erro HTTP ou envelope `{type: 'error'}` em erro legível do provider. */
export function ixcAssertOk(status: number, raw: unknown, path: string): void {
  const err = ixcErrorMessage(raw);
  if (err) throw new BadRequestException(`IXC (${path}): ${err}`);
  if (status === 401 || status === 403) {
    throw new BadRequestException(`IXC recusou o token (HTTP ${status}). Verifique o token e as "Redes permitidas" do usuário.`);
  }
  if (status === 404) {
    throw new BadRequestException(`IXC não encontrou a rota "${path}" (HTTP 404). Confira o nome da tabela.`);
  }
  if (status < 200 || status >= 300) {
    throw new BadRequestException(`IXC respondeu HTTP ${status} em "${path}".`);
  }
}

/** POST de listagem com o header obrigatório `ixcsoft: listar`. */
export function ixcRawList(
  ctx: ProviderContext,
  token: string,
  tabela: string,
  params: IxcListParams,
  timeoutMs: number,
) {
  return httpRequest(`${ixcBaseUrl(ctx)}/${tabela}`, {
    method: 'POST',
    headers: { Authorization: basicAuthHeader(token), ixcsoft: 'listar' },
    body: params,
    timeoutMs,
  });
}

/** Lista e redige cada linha antes de devolvê-la ao restante do sistema. */
export async function ixcList(
  ctx: ProviderContext,
  token: string,
  tabela: string,
  params: IxcListParams,
): Promise<Record<string, unknown>[]> {
  const res = await ixcRawList(ctx, token, tabela, params, 20_000);
  ixcAssertOk(res.status, res.data, tabela);
  return extractRegistros(res.data).map(redactRow);
}

/** Chama uma rota dedicada no modo LISTAR e preserva o envelope retornado. */
export async function ixcCallListar(
  ctx: ProviderContext,
  token: string,
  path: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  const res = await httpRequest(`${ixcBaseUrl(ctx)}/${path}`, {
    method: 'POST',
    headers: { Authorization: basicAuthHeader(token), ixcsoft: 'listar' },
    body,
    timeoutMs: 25_000,
  });
  ixcAssertOk(res.status, res.data, path);
  return res.data;
}

/** Escrita em tabela ou rota dedicada, sem o header `ixcsoft: listar`. */
export async function ixcWrite(
  ctx: ProviderContext,
  token: string,
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body: Record<string, unknown> | undefined,
): Promise<unknown> {
  const res = await httpRequest(`${ixcBaseUrl(ctx)}/${path}`, {
    method,
    headers: { Authorization: basicAuthHeader(token) },
    ...(body !== undefined ? { body } : {}),
    timeoutMs: 25_000,
  });
  ixcAssertOk(res.status, res.data, path);
  return res.data;
}
