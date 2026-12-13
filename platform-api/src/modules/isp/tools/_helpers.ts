// Helpers compartilhados pelas tools ISP. Split completo do isp-tools.ts em
// v0.13.31: uma tool por arquivo em `tools/<key>.tool.ts`, deps injetadas via
// interface (tools/_deps.ts), helpers puros e com deps aqui.
import { ToolExecutionContext } from '../../ai/tools/tool-registry.service';
import { SettingsService } from '../../core/settings/settings.service';
import { IspConnectionResolver } from '../isp-connection.resolver';
import { SCOPE_KEYS } from '../isp.constants';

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

/**
 * Resolve a conexão de ERP do escopo do run. `connection_id`, `filial` e `erp`
 * NÃO entram no schema das tools de propósito: escolher a conexão/ERP é decisão
 * de OPERADOR (prioridade da conexão / tag), nunca do modelo — ele confundia o
 * LOGIN do assinante com a conexão e passava `connection_id` inválido ("não
 * está ativa neste escopo"). O agente sempre auto-resolve pelo escopo; só nós
 * de workflow podem injetar esses args explicitamente (por isso o handler ainda
 * os lê, mas nenhuma tool os anuncia ao modelo).
 */
export async function connectionIdFor(
  resolver: IspConnectionResolver,
  args: Record<string, unknown>,
): Promise<string> {
  const connection = await resolver.resolve({
    connectionId: typeof args['connection_id'] === 'string' ? (args['connection_id'] as string) : undefined,
    tag: typeof args['filial'] === 'string' ? (args['filial'] as string) : undefined,
    providerKey: typeof args['erp'] === 'string' ? (args['erp'] as string) : undefined,
  });
  return connection.id;
}

/** Extrai do payload de args só as chaves de escopo reconhecidas. */
export function scopeFromArgs(args: Record<string, unknown>): Record<string, string> {
  const scope: Record<string, string> = {};
  for (const key of SCOPE_KEYS) {
    const v = args[key];
    if (typeof v === 'string' && v.trim()) scope[key] = v.trim();
  }
  return scope;
}

/** Canal do run (padrão WhatsApp pra não alterar o comportamento existente). */
export function channelKey(ctx: ToolExecutionContext): 'whatsapp' | 'connectchat' {
  return ctx.scopeKeys?.['channel'] === 'connectchat' ? 'connectchat' : 'whatsapp';
}

/**
 * Trava anti-enumeração por conversa (ConnectChat): no máx. 5 buscas por
 * documento a cada janela de 15 min. Reusa a chave que o reset já limpa
 * (document_attempts). Degrada graciosamente (não é erro).
 */
export async function documentLookupGuardFor(
  settings: SettingsService,
  session: string,
): Promise<{ blocked: boolean; motivo?: string }> {
  const key = `ai.connectchat.document_attempts.${session}`;
  const raw = await settings.getValue(key);
  const state = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? raw as Record<string, unknown> : {};
  const startedAt = typeof state['startedAt'] === 'number' ? state['startedAt'] : 0;
  const within = Date.now() - startedAt < 15 * 60 * 1000;
  const count = within && typeof state['count'] === 'number' ? state['count'] : 0;
  if (count >= 5) {
    return { blocked: true, motivo: 'Por segurança, não consigo fazer mais consultas de cadastro agora. Tente de novo daqui a alguns minutos.' };
  }
  await settings.set(key, { startedAt: within ? startedAt : Date.now(), count: count + 1 });
  return { blocked: false };
}
