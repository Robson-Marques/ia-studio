import { BadGatewayException, BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ProviderCategory } from '@prisma/client';
import { ProviderContext, ProviderMetadata, HealthResult } from '../../../../shared/integration/provider.interface';
import { BaseProvider } from './base.provider';

const OPERATIONS: Record<string, string> = {
  'estrutura.sites': '/sites',
  'estrutura.devices': '/devices?withInterfaces=true',
  'estrutura.devices.basico': '/devices',
  'estrutura.links': '/data-links',
  'estrutura.latencia': '/devices/{id}/statistics?interval=hour',
  'estrutura.estacoes': '/devices/{id}/detail?withStations=true',
};

@Injectable()
export class UispProvider extends BaseProvider {
  metadata(): ProviderMetadata {
    return {
      key: 'uisp', name: 'UISP (Rede de rádio)', category: ProviderCategory.IOT,
      description: 'Leitura de sites e equipamentos da rede UISP para análise estrutural.',
      icon: 'radio', secretKind: 'TOKEN',
      capabilities: ['health', 'discover', ...Object.keys(OPERATIONS).map((key) => `execute:${key}`)],
      wizardSchema: { testable: true, steps: [
        { id: 'endpoint', title: 'Servidor UISP', fields: [
          { key: 'base_url', label: 'URL do servidor', type: 'url', required: true,
            placeholder: 'https://unms.exemplo.com.br', help: 'Informe a origem do servidor, sem /nms/api-docs.' },
        ] },
        { id: 'token', title: 'Token de leitura', fields: [
          { key: 'token', label: 'API token UISP', type: 'password', secret: true, required: true,
            help: 'Crie um token de API somente leitura no UISP.' },
        ] },
      ] },
    };
  }

  private async request(ctx: ProviderContext, path: string, timeout = 30000): Promise<unknown> {
    const config = ctx.connection.config as Record<string, unknown>;
    let origin: URL;
    try {
      origin = new URL(String(config?.base_url ?? ''));
      if (origin.protocol !== 'https:' || origin.username || origin.password ||
          origin.pathname !== '/' || origin.search || origin.hash) throw new Error();
    } catch { throw new BadRequestException('Informe a origem HTTPS válida do servidor UISP.'); }
    const token = await ctx.secrets.get('token');
    if (!token) throw new BadRequestException('Token UISP não configurado.');
    let response: Response;
    try {
      response = await fetch(`${origin.origin}/nms/api/v2.1${path}`, {
        headers: { accept: 'application/json', 'x-auth-token': token },
        redirect: 'error', signal: AbortSignal.timeout(timeout),
      });
    } catch { throw new ServiceUnavailableException('Não foi possível consultar o servidor UISP.'); }
    if (response.status === 401 || response.status === 403) {
      throw new BadGatewayException('Token UISP recusado ou sem permissão de leitura.');
    }
    if (!response.ok) throw new ServiceUnavailableException(`UISP respondeu HTTP ${response.status}.`);
    try { return await response.json(); }
    catch { throw new ServiceUnavailableException('UISP retornou uma resposta JSON inválida.'); }
  }

  async health(ctx: ProviderContext): Promise<HealthResult> {
    try {
      const data = await this.request(ctx, '/sites');
      if (!Array.isArray(data)) throw new Error('Resposta inesperada de sites.');
      return { ok: true, detail: 'UISP acessível com leitura de sites.', checks: { endpoint: true, credentials: true } };
    } catch (error) {
      return { ok: false, detail: error instanceof Error ? error.message : 'Falha ao testar UISP.', checks: { credentials: false } };
    }
  }

  async execute(ctx: ProviderContext, operation: string, params?: unknown): Promise<unknown> {
    let path = Object.prototype.hasOwnProperty.call(OPERATIONS, operation) ? OPERATIONS[operation] : undefined;
    if (!path) throw new BadRequestException('Operação UISP não suportada.');
    const deviceOperation = operation === 'estrutura.latencia' || operation === 'estrutura.estacoes';
    if (deviceOperation) {
      const id = String((params as { id?: unknown } | null)?.id ?? '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
        throw new BadRequestException('ID de equipamento UISP inválido.');
      path = path.replace('{id}', id);
    }
    const data = await this.request(ctx, path, deviceOperation ? 5000 : 30000);
    if (deviceOperation ? !data || typeof data !== 'object' || Array.isArray(data) : !Array.isArray(data))
      throw new ServiceUnavailableException('UISP retornou uma resposta inválida.');
    return { data };
  }

  async discover() {
    return { resources: Object.keys(OPERATIONS).map((key) => ({ kind: 'operation', id: key, name: key })) };
  }
}
