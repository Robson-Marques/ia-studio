import { buildTopology, readRadioMetrics, RadioMetrics } from './uisp-telemetry';
type RecordValue = Record<string, unknown>;
export type NetworkState = 'online' | 'offline' | 'inactive' | 'unknown';
export interface UispDevice {
  id: string; name: string; model: string; type: string; state: NetworkState;
  tags: string[]; last_seen: string | null; is_radio: boolean;
  is_ap?: boolean;
  identification_status?: string | null; overview_status?: string | null;
  status_source?: 'overview' | 'identification' | null;
  role?: string | null;
  metrics?: RadioMetrics | null;
}

function record(value: unknown): RecordValue {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};
}
function string(value: unknown): string { return typeof value === 'string' ? value.trim() : ''; }
function state(value: unknown): NetworkState {
  switch (string(value).toLowerCase()) {
    case 'active': case 'online': case 'connected': return 'online';
    case 'disconnected': case 'offline': return 'offline';
    case 'inactive': case 'disabled': return 'inactive';
    default: return 'unknown';
  }
}

function timestamp(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

/** O estado operacional vem de overview.status. Usa identification.status em versões
 * que não enviam overview.status. Um valor desconhecido não confirma recuperação. */
export function uispDeviceStatus(id: RecordValue, overview: RecordValue) {
  const identification = string(id.status) || null;
  const operational = string(overview.status) || null;
  const identifiedState = state(identification), operationalState = state(operational);
  // O overview representa a conexão operacional. A identificação pode manter
  // um estado antigo após a recuperação. Equipamento desativado segue inativo.
  const effective: NetworkState = identifiedState === 'inactive' ? 'inactive'
    : operational ? operationalState : identifiedState;
  const source = identifiedState === 'inactive' ? 'identification' as const
    : operational ? 'overview' as const : identification ? 'identification' as const : null;
  return { state: effective, identification_status: identification,
    overview_status: operational, status_source: source };
}
function isRadio(id: RecordValue): boolean {
  const category = string(id.category).toLowerCase();
  if (category) return category === 'wireless';
  return ['airmax', 'airfiber', 'aircube', 'wave', 'uisplte', 'solarbeam'].includes(string(id.type).toLowerCase())
    || ['ap', 'station', 'wireless'].includes(string(id.role).toLowerCase());
}
/** Convenção operacional do provedor: AP é o prefixo do nome no UISP. */
export function isNamedAp(name: string): boolean {
  return /^AP(?:$|[\s_:\-])/i.test(name.trim());
}
function tagsOf(...sources: RecordValue[]): { tags: string[]; available: boolean } {
  const tags = new Set<string>();
  let available = false;
  for (const source of sources) {
    if (!Array.isArray(source.tags)) continue;
    available = true;
    for (const tag of source.tags) {
      const name = string(tag) || string(record(tag).name) || string(record(tag).label);
      if (name) tags.add(name);
    }
  }
  return { tags: [...tags].sort(), available };
}

/** Projeta apenas dados operacionais. Estados desconhecidos permanecem desconhecidos. */
export function analyzeUispStructure(rawSites: unknown, rawDevices: unknown, rawLinks?: unknown) {
  if (!Array.isArray(rawSites) || !Array.isArray(rawDevices)) throw new Error('Listas UISP inválidas.');
  let tagsAvailable = false;
  const sites = new Map<string, {
    id: string; name: string; type: string; parent_id: string | null; state: NetworkState;
    tags: string[]; address: string | null; latitude: string | null; longitude: string | null; devices: UispDevice[];
  }>();
  for (const item of rawSites) {
    const row = record(item), id = record(row.identification);
    const key = string(row.id) || string(id.id);
    if (!key || sites.has(key)) throw new Error('UISP retornou sites sem ID único.');
    const tags = tagsOf(row, id, record(row.description));
    tagsAvailable ||= tags.available;
    const description = record(row.description);
    const locations = [record(description.location), record(row.location), record(id.location)];
    const coordinate = (v: unknown) => {
      if ((typeof v !== 'number' && typeof v !== 'string') || (typeof v === 'string' && !v.trim())) return null;
      const n = Number(v);
      return Number.isFinite(n) ? String(n) : null;
    };
    const firstCoordinate = (key: 'latitude' | 'longitude', limit: number) => {
      for (const location of locations) {
        const value = coordinate(location[key]);
        if (value !== null && Math.abs(Number(value)) <= limit) return value;
      }
      return null;
    };
    const lat = firstCoordinate('latitude', 90), lon = firstCoordinate('longitude', 180);
    const siteStatus = string(record(row.overview).status) || string(id.status);
    // "active" em um site pode indicar cadastro habilitado, sem confirmar conectividade.
    const siteState = ['online', 'offline', 'connected', 'disconnected', 'inactive', 'disabled'].includes(siteStatus.toLowerCase())
      ? state(siteStatus) : 'unknown';
    sites.set(key, { id: key, name: string(id.name) || key, type: string(id.type),
      parent_id: string(id.parent) || string(record(id.parent).id) || null,
      state: siteState, tags: tags.tags, address: string(description.address) || string(row.address) || null,
      latitude: lat !== null && Math.abs(Number(lat)) <= 90 ? lat : null,
      longitude: lon !== null && Math.abs(Number(lon)) <= 180 ? lon : null, devices: [] });
  }
  const unassigned: UispDevice[] = [];
  const seen = new Set<string>();
  for (const item of rawDevices) {
    const row = record(item), id = record(row.identification), site = record(id.site), overview = record(row.overview);
    const key = string(id.id);
    if (!key || seen.has(key)) throw new Error('UISP retornou equipamentos sem ID único.');
    seen.add(key);
    const tags = tagsOf(row, id, record(row.meta));
    tagsAvailable ||= tags.available;
    const name = string(id.displayName) || string(id.name) || string(id.hostname) || key;
    const device = { id: key, name, is_ap: isNamedAp(name),
      model: string(id.modelName) || string(id.model), type: string(id.type), ...uispDeviceStatus(id, overview),
      tags: tags.tags, last_seen: timestamp(overview.lastSeen), is_radio: isRadio(id) || isNamedAp(name),
      role: string(id.role) || null, metrics: readRadioMetrics(row) };
    const parent = sites.get(string(site.id) || string(id.site) || string(id.siteId));
    if (parent) parent.devices.push(device);
    else unassigned.push(device);
  }
  const allSites = [...sites.values()];
  const devices = [...allSites.flatMap((site) => site.devices), ...unassigned];
  const counts = { sites: allSites.length, sites_offline: allSites.filter((s) => s.state === 'offline').length,
    devices: devices.length, online: 0, offline: 0, inactive: 0, unknown: 0 };
  for (const device of devices) counts[device.state]++;
  const topology = buildTopology(rawLinks, [
    ...allSites.flatMap((s) => s.devices.map((d) => ({ ...d, site_id: s.id }))),
    ...unassigned.map((d) => ({ ...d, site_id: null })),
  ], allSites);
  return { counts, tags_available: tagsAvailable, sites: allSites, unassigned, topology };
}
