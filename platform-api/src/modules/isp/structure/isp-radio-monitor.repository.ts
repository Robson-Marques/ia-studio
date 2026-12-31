import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { UispDevice } from './uisp-structure';
import { reconcileRadioAlerts } from './isp-radio-alert.repository';
import type { AlertSite } from './isp-whatsapp-group.logic';
import { networkIncidentObservations } from './isp-pop.logic';
import { matchIncidentObservation } from './isp-incident-match';
import { reconcileRadioTelemetry } from './isp-radio-telemetry.repository';
import { Diagnostic, NetworkTopology } from './uisp-telemetry';
import type { RadioLatency } from './uisp-telemetry';

export interface RadioObservation extends UispDevice { site_id: string | null; site_name: string | null;
  latency?: RadioLatency | null; latencySamples?: RadioLatency[] }

@Injectable()
export class IspRadioMonitorRepository {
  constructor(private readonly prisma: PrismaService) {}

  async latencyTransitions(connectionId: string, devices: RadioObservation[]) {
    const open = await this.prisma.ispRadioIncident.findMany({ where: { connection_id: connectionId, status: 'OPEN' } });
    const observations = networkIncidentObservations(devices);
    const openIds = new Set(open.flatMap((i) => {
      const match = matchIncidentObservation(i, devices, observations);
      return match?.kind === 'DEVICE' ? [match.id] : [];
    }));
    return devices.filter((d) => d.state === 'offline' && !openIds.has(d.id) || d.state === 'online' && openIds.has(d.id))
      .sort((a, b) => Number(b.state === 'online') - Number(a.state === 'online'));
  }

  async reconcile(connectionId: string, observedAt: Date, radios: RadioObservation[], counts: Prisma.InputJsonValue,
    sites: AlertSite[] = [], topology?: NetworkTopology) {
    return this.prisma.$transaction(async (tx) => {
      const [lock] = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(hashtext(${`uisp-radio:${connectionId}`})) AS locked`;
      if (!lock.locked) return { skipped: true, opened: 0, resolved: 0 };
      const monitor = await tx.ispRadioMonitor.findUnique({ where: { connection_id: connectionId } });
      if (monitor?.last_success_at && monitor.last_success_at >= observedAt) return { skipped: true, opened: 0, resolved: 0 };
      const pulses: import('./isp-radio-telemetry.repository').HealthPulse[] = [];
      const diagnostics = await reconcileRadioTelemetry(tx, connectionId, observedAt, radios, topology, pulses);
      const open = await tx.ispRadioIncident.findMany({ where: { connection_id: connectionId, status: 'OPEN' },
        include: { ticket_occurrence: { include: { ticket: true } } } });
      const byDevice = new Map(open.map((item) => [item.device_id, item]));
      const observations = networkIncidentObservations(radios);
      const matched = new Map(open.map((r) => [r.id, matchIncidentObservation(r, radios, observations)]));
      for (const state of ['online', 'offline', 'inactive', 'unknown', 'missing']) {
        const ids = open.filter((r) => (matched.get(r.id)?.state ?? 'missing') === state).map((r) => r.id);
        if (ids.length) await tx.ispRadioIncident.updateMany({ where: { id: { in: ids } }, data: { last_observed_state: state } });
      }
      const offline = observations.filter((radio) => radio.state === 'offline');
      // Mantém a resolução dos incidentes legados de rádio sem abrir novos para CPEs.
      const observedOpenIds = new Set([...matched.values()].filter((r) => !!r).map((r) => r!.id));
      const newIncidents = offline.filter((radio) => !observedOpenIds.has(radio.id));
      if (newIncidents.length) await tx.ispRadioIncident.createMany({ data: newIncidents.map((radio) => ({
        connection_id: connectionId, device_id: radio.id, device_name: radio.name, model: radio.model,
        kind: radio.kind, ticket_suppressed: radio.ticket_suppressed, last_observed_state: 'offline', episode_managed: true,
        site_id: radio.site_id, site_name: radio.site_name, tags: radio.tags,
        active_key: `${connectionId}:${radio.id}`, status: 'OPEN', opened_at: observedAt, last_seen_at: observedAt,
        ...(radio.kind === 'DEVICE' && diagnostics.has(radio.id) ? { diagnostics: diagnostics.get(radio.id)! as Prisma.InputJsonValue } : {}),
      })) });
      const stillOffline = open.filter((r) => matched.get(r.id)?.state === 'offline').map((r) => r.id);
      if (stillOffline.length) await tx.ispRadioIncident.updateMany({ where: { id: { in: stillOffline } }, data: { last_seen_at: observedAt } });
      // Libera incidentes individuais após uma recuperação parcial do site.
      for (const kind of ['DEVICE', 'POP'] as const) for (const suppressed of [true, false]) {
        const ids = offline.filter((r) => r.kind === kind && r.ticket_suppressed === suppressed && byDevice.has(r.id))
          .map((r) => byDevice.get(r.id)!.id);
        if (ids.length) await tx.ispRadioIncident.updateMany({ where: { id: { in: ids } },
          data: { kind, ticket_suppressed: suppressed } });
      }
      const resolvedIds = open.filter((r) => matched.get(r.id)?.state === 'online' ||
        (!matched.get(r.id) && r.ticket_occurrence?.up_skipped &&
          r.ticket_occurrence.ticket.closed_at && !r.ticket_occurrence.ticket.ixc_os_id)).map((r) => r.id);
      if (resolvedIds.length) await tx.ispRadioIncident.updateMany({ where: { id: { in: resolvedIds } }, data: {
        status: 'RESOLVED', resolved_at: observedAt, active_key: null, ticket_suppressed: false,
      } });
      for (const incident of open.filter((r) => resolvedIds.includes(r.id))) {
        const observation = matched.get(incident.id);
        const current = observation && diagnostics.get(observation.id);
        if (!current || current.after === null) continue;
        const old = incident.diagnostics as Diagnostic | null;
        const merged = { ...current, communication_interrupted: true, upstream: old?.upstream ?? current.upstream,
          path: old?.path?.length ? old.path : current.path };
        await tx.ispRadioIncident.update({ where: { id: incident.id }, data: { diagnostics: merged as Prisma.InputJsonValue } });
      }
      await reconcileRadioAlerts(tx, connectionId, observedAt, radios, pulses, open.filter(i => !i.episode_managed), diagnostics);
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

  async closeUnconfirmed(connectionId: string, incidentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.ispRadioIncident.updateMany({ where: { id: incidentId, connection_id: connectionId,
        status: 'OPEN', last_observed_state: { in: ['missing', 'inactive', 'unknown'] } },
        data: { status: 'RESOLVED', resolved_at: new Date(), active_key: null, ticket_suppressed: false } });
      if (result.count) await tx.ispRadioTicketOccurrence.updateMany({ where: { incident_id: incidentId },
        data: { up_skipped: true } });
      return result.count;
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
    const managed = incidents.filter(i => i.episode_managed);
    const episodes = managed.length ? await this.prisma.ispRadioAlertEpisode.findMany({ where: {
      connection_id: connectionId, device_id: { in: [...new Set(managed.map(i => i.device_id))] },
      kind: { in: ['LATENCY', 'COMMUNICATION'] } }, orderBy: { first_at: 'desc' } }) : [];
    const ticketIds = [...new Set(episodes.flatMap(e => e.ticket_id ? [e.ticket_id] : []))];
    const tickets = ticketIds.length ? await this.prisma.ispRadioTicket.findMany({ where: { id: { in: ticketIds } },
      select: { id: true, ixc_os_id: true, closed_at: true } }) : [];
    const ticketMap = new Map(tickets.map(t => [t.id, t]));
    const rows = incidents.map(i => {
      const episode = i.episode_managed ? episodes.find(e => e.device_id === i.device_id &&
        e.first_at <= i.opened_at && (!e.closed_at || e.closed_at >= i.opened_at)) : null;
      return { ...i, alert_episode: episode ? { kind: episode.kind, occurrence_count: episode.occurrence_count,
        ticket: episode.ticket_id ? ticketMap.get(episode.ticket_id) ?? null : null } : null };
    });
    return { monitor, incidents: rows, ticket_config: config, open_count: openCount, resolved_count: resolvedCount, page, page_size: pageSize };
  }
}
