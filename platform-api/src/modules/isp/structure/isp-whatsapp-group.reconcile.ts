import type { Prisma } from '@prisma/client';
import type { RadioObservation } from './isp-radio-monitor.repository';
import { groupAlertText, siteRadioStates } from './isp-whatsapp-group.logic';

export async function reconcileWhatsappGroups(tx: Prisma.TransactionClient, uispId: string, at: Date, radios: RadioObservation[]) {
  const routes = await tx.ispWhatsappGroupRoute.findMany({ where: { uisp_id: uispId, enabled: true } });
  if (!routes.length) return;
  const sites = siteRadioStates(radios);
  for (const route of routes) {
    const states = await tx.ispWhatsappSiteState.findMany({ where: { route_id: route.id } });
    const previous = new Map(states.map((s) => [s.site_id, s]));
    for (const site of sites) {
      const old = previous.get(site.id);
      if (old?.state === site.state) continue;
      const notify = site.state === 'DOWN' || old?.state === 'DOWN';
      const revision = (old?.revision ?? 0) + (notify ? 1 : 0);
      const previousDownAt = old?.down_at ?? null;
      const downAt = site.state === 'DOWN' ? at : null;
      await tx.ispWhatsappSiteState.upsert({ where: { route_id_site_id: { route_id: route.id, site_id: site.id } },
        create: { route_id: route.id, site_id: site.id, state: site.state, down_at: downAt, revision },
        update: { state: site.state, down_at: downAt, revision } });
      if (notify) await tx.ispWhatsappGroupEvent.create({ data: { route_id: route.id, site_id: site.id, revision,
        body: groupAlertText(site.name, site.state, at, previousDownAt, site.count) } });
    }
  }
}
