import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConnectionStatus } from '@prisma/client';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { analyzeUispStructure } from './uisp-structure';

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

}
