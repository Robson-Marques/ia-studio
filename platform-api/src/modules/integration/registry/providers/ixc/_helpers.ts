// Helpers puros para os argumentos e rótulos usados pelo provider IXC.
import { BadRequestException } from '@nestjs/common';
import { ZERO_MEANS_UNSET } from '../ixc.helpers';
import type { IxcGridFilter, IxcListParams } from '../ixc.helpers';

/** Data/hora atual no padrão do IXC: DD/MM/AAAA HH:mm:ss (America/Sao_Paulo). */
export function agoraIxc(): string {
  const fmt = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date())) parts[part.type] = part.value;
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`;
}

/** Lê string não vazia de `args[key]`, convertendo números para texto. */
export function strArg(args: Record<string, unknown>, key: string, required = false): string | undefined {
  const value = args[key];
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number') return String(value);
  if (required) throw new BadRequestException(`Parâmetro "${key}" obrigatório.`);
  return undefined;
}

/** Mapeia as chaves de escopo para filtros IXC e rejeita zero quando é sentinela. */
export function scopeFilters(args: Record<string, unknown>, map: Record<string, string>): IxcGridFilter[] {
  const filters: IxcGridFilter[] = [];
  for (const [scopeKey, column] of Object.entries(map)) {
    const value = args[scopeKey];
    if (typeof value !== 'string' || !value.trim()) continue;
    const trimmed = value.trim();
    if (trimmed === '0' && ZERO_MEANS_UNSET.has(scopeKey)) {
      throw new BadRequestException(
        `Filtro de escopo "${scopeKey}" com valor "0": no IXC isso significa "não configurado" e casaria com todos os clientes. Use um escopo real (porta_pon, id_cto ou id_olt).`,
      );
    }
    filters.push({ TB: column, OP: '=', P: trimmed });
  }
  return filters;
}

/** Cria os parâmetros de uma busca simples por igualdade. */
export function eqFilter(field: string, value: string, sortname: string): IxcListParams {
  return { qtype: field, query: value, oper: '=', page: '1', rp: '50', sortname, sortorder: 'asc' };
}

/** Usa `dados` explícito ou remove os campos de controle do payload. */
export function payloadFromArgs(args: Record<string, unknown>): Record<string, unknown> {
  if (args['dados'] && typeof args['dados'] === 'object') return args['dados'] as Record<string, unknown>;
  const rest: Record<string, unknown> = { ...args };
  delete rest['tabela'];
  delete rest['id'];
  return rest;
}

/** Retorna o primeiro campo de rótulo com conteúdo. */
export function firstLabel(row: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}
