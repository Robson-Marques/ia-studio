import { BadRequestException } from '@nestjs/common';
import { extractRegistros, redactRow } from '../ixc.helpers';

type RecordValue = Record<string, unknown>;
const object = (v: unknown): v is RecordValue => !!v && typeof v === 'object' && !Array.isArray(v);

/** Algumas instalações devolvem o JSON de listagem como uma string JSON. */
export function normalizeIxcStructureResponse(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const text = raw.trim();
  if (!text.startsWith('{') && !text.startsWith('[') && !text.startsWith('"')) return raw;
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'string' && /^[\s]*[\[{]/.test(parsed) ? JSON.parse(parsed) : parsed;
  } catch { return raw; }
}

export function isIxcExplicitEmptyList(raw: unknown): boolean {
  if (!object(raw)) return false;
  if (raw.total !== undefined && raw.total !== null && raw.total !== '' && Number(raw.total) > 0) return false;
  const records = raw.registros;
  if (Array.isArray(records) && records.length) return false;
  if (object(records) && Object.keys(records).length) return false;
  if (records !== undefined && records !== null && records !== false && records !== '' &&
      !Array.isArray(records) && !object(records)) return false;
  const message = String(raw.message ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const noRecords = /^(?:nenhum registro (?:foi )?encontrado|nao (?:ha|existem) registros?|nao foram encontrados registros|sem registros?)(?: (?:nesta|nessa|na|para esta|para essa|para a) consulta| cadastrados?| encontrados?)?[.!]?$/.test(message);
  const success = String(raw.type ?? '').toLowerCase() === 'success';
  const failureMessage = /permiss|autoriz|negad|falha|erro|denied|error|indispon|bloque|invalid|restri|forbidden/.test(message);
  const totalZero = (raw.total === 0 || raw.total === '0') &&
    ((success && !failureMessage) || (raw.type === undefined && !message));
  const successWithNull = success && Object.prototype.hasOwnProperty.call(raw, 'registros') &&
    (records === null || records === false) && raw.total === undefined && !failureMessage;
  return noRecords || totalZero || successWithNull;
}

export function parseIxcStructureList(raw: unknown): { data: RecordValue[]; total?: unknown } {
  if (isIxcExplicitEmptyList(raw)) return { data: [], total: 0 };
  const records = Array.isArray(raw) ? raw : object(raw) ? raw.registros : undefined;
  if (!Array.isArray(records) && !object(records)) {
    const keys = object(raw) ? Object.keys(raw).filter((k) => /^[a-z_]{1,32}$/i.test(k)).slice(0, 8).join(', ') : '';
    const shape = raw === null ? 'vazio' : Array.isArray(raw) ? 'lista' : typeof raw;
    throw new BadRequestException('IXC retornou formato inesperado em estrutura (tipo ' + shape +
      (keys ? '; campos ' + keys : '') + '). Verifique a resposta e a permissão de listagem de estruturas.');
  }
  const rows = Array.isArray(raw) ? raw : extractRegistros(raw);
  if (rows.some((row) => !object(row) || !/^[1-9]\d*$/.test(String(row.id ?? ''))))
    throw new BadRequestException('IXC retornou registros de estrutura sem ID válido.');
  const total = object(raw) ? raw.total : undefined;
  if (total !== undefined && Number(total) > 0 && rows.length === 0)
    throw new BadRequestException('IXC informou estruturas, mas retornou uma página vazia.');
  return { data: rows.map(redactRow), total };
}
