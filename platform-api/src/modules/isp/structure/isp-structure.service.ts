import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConnectionStatus } from '@prisma/client';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { analyzeUispStructure } from './uisp-structure';
import { connectedStations, latestLatency, latencySamples } from './uisp-telemetry';

@Injectable()
export class IspStructureService {
  constructor(private readonly connections: ConnectionsRepository, private readonly integration: ConnectionsService) {}

  async listConnections() {
    const rows = await this.connections.findAll({ providerKey: 'uisp', status: ConnectionStatus.ACTIVE });
    return rows.map(({ id, name, provider_key }) => ({ id, name, provider_key }));
  }

  private async requireConnection(id: string, provider: string) {
    const connection = await this.connections.findById(id);
    if (!connection || connection.provider_key !== provider || connection.status !== ConnectionStatus.ACTIVE) {
      throw new BadRequestException(`Selecione uma conexão ${provider.toUpperCase()} ativa.`);
    }
  }

  async analyze(id: string) {
    await this.requireConnection(id, 'uisp');
    const [sites, devices, links] = await Promise.all([
      this.integration.execute(id, 'estrutura.sites', {}),
      this.integration.execute(id, 'estrutura.devices', {}).catch(() =>
        this.integration.execute(id, 'estrutura.devices.basico', {})),
      this.integration.execute(id, 'estrutura.links', {}).catch(() => null),
    ]);
    try {
      const result = analyzeUispStructure((sites as { data: unknown }).data, (devices as { data: unknown }).data,
        (links as { data: unknown } | null)?.data);
      return { ...result, connection_id: id, collected_at: new Date().toISOString() };
    } catch (error) {
      throw new ServiceUnavailableException(error instanceof Error ? error.message : 'Resposta estrutural inválida.');
    }
  }

  async deviceLatency(connectionId: string, deviceId: string) {
    const result = await this.integration.execute(connectionId, 'estrutura.latencia', { id: deviceId });
    return latestLatency((result as { data: unknown }).data);
  }

  async deviceLatencySamples(connectionId: string, deviceId: string) {
    const result = await this.integration.execute(connectionId, 'estrutura.latencia', { id: deviceId });
    return latencySamples((result as { data: unknown }).data);
  }

  async deviceDiagnostics(connectionId: string, deviceId: string, includeStations: boolean) {
    await this.requireConnection(connectionId, 'uisp');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(deviceId))
      throw new BadRequestException('ID de equipamento UISP inválido.');
    const [ping, detail] = await Promise.allSettled([
      this.deviceLatency(connectionId, deviceId),
      includeStations ? this.integration.execute(connectionId, 'estrutura.estacoes', { id: deviceId }) : Promise.resolve(null),
    ]);
    const raw = detail.status === 'fulfilled' ? (detail.value as { data: any } | null)?.data : null;
    const available = Array.isArray(raw?.interfaces) && raw.interfaces.some((i: any) => Array.isArray(i?.stations));
    return { latency: ping.status === 'fulfilled' ? ping.value : null,
      latencyAvailable: ping.status === 'fulfilled', stations: available ? connectedStations(raw) : null };
  }
}
