import type { Prisma } from '@prisma/client';
import type { RadioObservation } from './isp-radio-monitor.repository';
import { AlertSite, groupAlertText, networkAlertStates } from './isp-whatsapp-group.logic';
import { Diagnostic, diagnosticText } from './uisp-telemetry';

export async function reconcileWhatsappGroups(tx: Prisma.TransactionClient, uispId: string, at: Date, radios: RadioObservation[],
  sites: AlertSite[] = [], diagnostics: Map<string, Diagnostic> = new Map()) {
  const routes = await tx.ispWhatsappGroupRoute.findMany({ where: { uisp_id: uispId, enabled: true } });
  if (!routes.length) return;
  const observations = networkAlertStates(radios, sites);
  for (const route of routes) {
    const states = await tx.ispWhatsappSiteState.findMany({ where: { route_id: route.id } });
    const previous = new Map(states.map((s) => [s.site_id, s]));
    for (const site of observations) {
      // Mantém o histórico dos avisos de AP já existentes.
      const key = !previous.has(site.id) && site.legacyId && previous.has(site.legacyId) ? site.legacyId : site.id;
      const old = previous.get(key);
      if (!old && site.state === 'UP') continue;
      if (old?.state === site.state) continue;
      const notify = site.state === 'DOWN' || (site.state === 'UP' && old?.state === 'DOWN');
      const revision = (old?.revision ?? 0) + (notify ? 1 : 0);
      const previousDownAt = old?.down_at ?? null;
      const downAt = site.state === 'DOWN' ? at : null;
      await tx.ispWhatsappSiteState.upsert({ where: { route_id_site_id: { route_id: route.id, site_id: key } },
        create: { route_id: route.id, site_id: key, state: site.state, down_at: downAt, revision },
        update: { state: site.state, down_at: downAt, revision } });
      if (notify) {
        const isDevice = site.id.startsWith('device:');
        const diagnostic = isDevice ? diagnostics.get(site.id.slice(7)) : undefined;
        const detail = diagnosticText(diagnostic && site.state === 'UP' ? { ...diagnostic, communication_interrupted: true } : diagnostic,
          site.state === 'DOWN' ? 'DOWN' : 'UP');
        await tx.ispWhatsappGroupEvent.create({ data: { route_id: route.id, site_id: key, revision,
          body: groupAlertText(site.name, site.state, at, previousDownAt, site.siteName, isDevice) + (detail ? '\n' + detail : '') } });
      }
    }
  }
}
