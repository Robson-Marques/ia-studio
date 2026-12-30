import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { UispDevice } from './uisp-structure';
import { reconcileWhatsappGroups } from './isp-whatsapp-group.reconcile';
import type { AlertSite } from './isp-whatsapp-group.logic';
import { networkIncidentObservations } from './isp-pop.logic';

export interface RadioObservation extends UispDevice { site_id: string | null; site_name: string | null }

@Injectable()
export class IspRadioMonitorRepository {
  constructor(private readonly prisma: PrismaService) {}

  async reconcile(connectionId: string, observedAt: Date, radios: RadioObservation[], counts: Prisma.InputJsonValue, sites: AlertSite[] = []) {
    return this.prisma.$transaction(async (tx) => {
      const [lock] = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(hashtext(${`uisp-radio:${connectionId}`})) AS locked`;
      if (!lock.locked) return { skipped: true, opened: 0, resolved: 0 };
      const monitor = await tx.ispRadioMonitor.findUnique({ where: { connection_id: connectionId } });
      if (monitor?.last_success_at && monitor.last_success_at >= observedAt) return { skipped: true, opened: 0, resolved: 0 };
      const open = await tx.ispRadioIncident.findMany({ where: { connection_id: connectionId, status: 'OPEN' } });
      const byDevice = new Map(open.map((item) => [item.device_id, item]));
      const observations = networkIncidentObservations(radios);
      const currentStates = new Map([...radios, ...observations].map((r) => [r.id, r.state]));
      // Incidentes sem correspondência na coleta permanecem abertos para investigação.
      for (const state of ['online', 'offline', 'inactive', 'unknown', 'missing']) {
        const ids = open.filter((r) => (currentStates.get(r.device_id) ?? 'missing') === state).map((r) => r.id);
        if (ids.length) await tx.ispRadioIncident.updateMany({ where: { id: { in: ids } }, data: { last_observed_state: state } });
      }
      const offline = observations.filter((radio) => radio.state === 'offline');
      // Mantém a resolução dos incidentes legados de rádio sem abrir novos para CPEs.
      const onlineIds = new Set([...radios.filter((r) => r.state === 'online'),
        ...observations.filter((r) => r.kind === 'POP' && r.state === 'online')].map((r) => r.id));
      const newIncidents = offline.filter((radio) => !byDevice.has(radio.id));
      if (newIncidents.length) await tx.ispRadioIncident.createMany({ data: newIncidents.map((radio) => ({
        connection_id: connectionId, device_id: radio.id, device_name: radio.name, model: radio.model,
        kind: radio.kind, ticket_suppressed: radio.ticket_suppressed, last_observed_state: 'offline',
        site_id: radio.site_id, site_name: radio.site_name, tags: radio.tags,
        active_key: `${connectionId}:${radio.id}`, status: 'OPEN', opened_at: observedAt, last_seen_at: observedAt,
      })) });
      const stillOffline = [...radios.filter((r) => r.state === 'offline'), ...offline]
        .filter((radio) => byDevice.has(radio.id)).map((radio) => byDevice.get(radio.id)!.id);
      if (stillOffline.length) await tx.ispRadioIncident.updateMany({ where: { id: { in: stillOffline } }, data: { last_seen_at: observedAt } });
      // Libera incidentes individuais após uma recuperação parcial do site.
      for (const kind of ['DEVICE', 'POP'] as const) for (const suppressed of [true, false]) {
        const ids = offline.filter((r) => r.kind === kind && r.ticket_suppressed === suppressed && byDevice.has(r.id))
          .map((r) => byDevice.get(r.id)!.id);
        if (ids.length) await tx.ispRadioIncident.updateMany({ where: { id: { in: ids } },
          data: { kind, ticket_suppressed: suppressed } });
      }
      const resolvedIds = open.filter((r) => onlineIds.has(r.device_id)).map((r) => r.id);
      if (resolvedIds.length) await tx.ispRadioIncident.updateMany({ where: { id: { in: resolvedIds } }, data: {
        status: 'RESOLVED', resolved_at: observedAt, last_seen_at: observedAt, active_key: null, ticket_suppressed: false,
      } });
      await reconcileWhatsappGroups(tx, connectionId, observedAt, radios, sites);
      await tx.ispRadioMonitor.upsert({ where: { connection_id: connectionId }, create: {
        connection_id: connectionId, last_attempt_at: observedAt, last_success_at: observedAt, last_error: null, last_counts: counts,
      }, update: { last_attempt_at: observedAt, last_success_at: observedAt, last_error: null, last_counts: counts } });
      return { skipped: false, opened: newIncidents.length, resolved: resolvedIds.length, counts };
    }, { timeout: 60000 });
  }

  recordFailure(connectionId: string, at: Date, message: string) {
    return this.prisma.ispRadioMonitor.upsert({ where: { connection_id: connectionId },
      create: { connection_id: connectionId, last_attempt_at: at, last_error: message },
      update: { last_attempt_at: at, last_error: message },
    });
  }

  async dashboard(connectionId: string, status?: 'OPEN' | 'RESOLVED', page = 1) {
    const pageSize = 20;
    const [monitor, incidents, openCount, resolvedCount, config] = await Promise.all([
      this.prisma.ispRadioMonitor.findUnique({ where: { connection_id: connectionId } }),
      this.prisma.ispRadioIncident.findMany({ where: { connection_id: connectionId, ...(status ? { status } : {}) },
        include: { ticket_occurrence: { include: { ticket: { select: { ixc_ticket_id: true, ixc_os_id: true, closed_at: true } } } } },
        orderBy: [{ opened_at: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.ispRadioIncident.count({ where: { connection_id: connectionId, status: 'OPEN' } }),
      this.prisma.ispRadioIncident.count({ where: { connection_id: connectionId, status: 'RESOLVED' } }),
      this.prisma.ispStructureSyncConfig.findUnique({ where: { uisp_id: connectionId }, select: {
        enabled: true, tickets_enabled: true, ticket_last_run_at: true, ticket_last_error: true } }),
    ]);
    return { monitor, incidents, ticket_config: config, open_count: openCount, resolved_count: resolvedCount, page, page_size: pageSize };
  }
}
