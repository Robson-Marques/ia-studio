import { BadRequestException, ConflictException, HttpException, Injectable } from '@nestjs/common';
import { ConnectionStatus } from '@prisma/client';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { IspStructureService } from './isp-structure.service';
import { IspRadioMonitorRepository, RadioObservation } from './isp-radio-monitor.repository';

@Injectable()
export class IspRadioMonitorService {
  private readonly running = new Set<string>();
  constructor(private readonly connections: ConnectionsRepository, private readonly structure: IspStructureService,
    private readonly repository: IspRadioMonitorRepository) {}

  async sync(connectionId: string) {
    const connection = await this.connections.findById(connectionId);
    if (!connection || connection.provider_key !== 'uisp' || connection.status !== ConnectionStatus.ACTIVE) {
      throw new BadRequestException('Selecione uma conexão UISP ativa.');
    }
    if (this.running.has(connectionId)) return { skipped: true, opened: 0, resolved: 0 };
    this.running.add(connectionId);
    const observedAt = new Date();
    try {
      const analysis = await this.structure.analyze(connectionId);
      const radios: RadioObservation[] = [
        ...analysis.sites.flatMap((site) => site.devices
          .map((device) => ({ ...device, site_id: site.id, site_name: site.name }))),
        ...analysis.unassigned.map((device) => ({ ...device, site_id: null, site_name: null })),
      ];
      // Prioriza transições e percorre os demais equipamentos em lotes limitados.
      const transitions = (await this.repository.latencyTransitions(connectionId, radios)).slice(0, 24);
      const candidates = radios.filter(d => d.state === 'online' || d.state === 'offline')
        .sort((a, b) => a.id.localeCompare(b.id));
      const offset = candidates.length ? (Math.floor(observedAt.getTime() / 60000) * 32) % candidates.length : 0;
      const periodic = Array.from({ length: Math.min(32, candidates.length) }, (_, i) => candidates[(offset + i) % candidates.length]);
      const batch = [...new Map([...transitions, ...periodic].map(d => [d.id, d])).values()];
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(8, batch.length) }, async () => {
        for (;;) {
          const device = batch[next++];
          if (!device) break;
          try {
            device.latencySamples = await this.structure.deviceLatencySamples(connectionId, device.id);
            device.latency = device.latencySamples.at(-1) ?? null;
          }
          catch { /* UISP pode não disponibilizar estatísticas para este equipamento. */ }
        }
      }));
      const radioCounts = radios;
      return await this.repository.reconcile(connectionId, observedAt, radios, {
        total: radioCounts.length, online: radioCounts.filter((r) => r.state === 'online').length,
        offline: radioCounts.filter((r) => r.state === 'offline').length,
        unknown: radioCounts.filter((r) => r.state === 'unknown').length,
        inactive: radioCounts.filter((r) => r.state === 'inactive').length,
      }, analysis.sites.map(({ id, name, state }) => ({ id, name, state })), analysis.topology);
    } catch (error) {
      const message = error instanceof HttpException ? error.message : 'Falha ao sincronizar a rede UISP.';
      await this.repository.recordFailure(connectionId, observedAt, message);
      throw error;
    } finally { this.running.delete(connectionId); }
  }

  async dashboard(connectionId: string, status?: string, rawPage?: string) {
    const connection = await this.connections.findById(connectionId);
    if (!connection || connection.provider_key !== 'uisp') throw new BadRequestException('Conexão UISP inválida.');
    if (status && status !== 'OPEN' && status !== 'RESOLVED') throw new BadRequestException('Status inválido.');
    const page = Number(rawPage ?? 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw new BadRequestException('Página inválida.');
    return this.repository.dashboard(connectionId, status as 'OPEN' | 'RESOLVED' | undefined, page);
  }

  async closeUnconfirmed(connectionId: string, incidentId: string, confirmed: unknown) {
    if (confirmed !== true) throw new BadRequestException('Confirme o encerramento do incidente local.');
    const connection = await this.connections.findById(connectionId);
    if (!connection || connection.provider_key !== 'uisp') throw new BadRequestException('Conexão UISP inválida.');
    const count = await this.repository.closeUnconfirmed(connectionId, incidentId);
    if (!count) throw new ConflictException('Incidente já encerrado ou com estado confirmado pelo UISP.');
    return { closed: true };
  }
}
