type RecordValue = Record<string, unknown>;
export type NetworkState = 'online' | 'offline' | 'inactive' | 'unknown';
export interface UispDevice {
  id: string; name: string; model: string; type: string; state: NetworkState;
  tags: string[]; last_seen: string | null; is_radio: boolean;
}

function record(value: unknown): RecordValue {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};
}
function string(value: unknown): string { return typeof value === 'string' ? value.trim() : ''; }
function state(value: unknown): NetworkState {
  switch (string(value).toLowerCase()) {
    case 'active': return 'online';
    case 'disconnected': return 'offline';
    case 'inactive': case 'disabled': return 'inactive';
    default: return 'unknown';
  }
}
function isRadio(id: RecordValue): boolean {
  const category = string(id.category).toLowerCase();
  if (category) return category === 'wireless';
  return ['airmax', 'airfiber', 'aircube', 'wave', 'uisplte', 'solarbeam'].includes(string(id.type).toLowerCase())
    || ['ap', 'station', 'wireless'].includes(string(id.role).toLowerCase());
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
export function analyzeUispStructure(rawSites: unknown, rawDevices: unknown) {
  if (!Array.isArray(rawSites) || !Array.isArray(rawDevices)) throw new Error('Listas UISP inválidas.');
  let tagsAvailable = false;
  const sites = new Map<string, {
    id: string; name: string; type: string; parent_id: string | null; state: NetworkState;
    tags: string[]; devices: UispDevice[];
  }>();
  for (const item of rawSites) {
    const row = record(item), id = record(row.identification);
    const key = string(row.id) || string(id.id);
    if (!key || sites.has(key)) throw new Error('UISP retornou sites sem ID único.');
    const tags = tagsOf(row, id, record(row.description));
    tagsAvailable ||= tags.available;
    sites.set(key, { id: key, name: string(id.name) || key, type: string(id.type),
      parent_id: string(id.parent) || string(record(id.parent).id) || null,
      state: state(id.status), tags: tags.tags, devices: [] });
  }
  const unassigned: UispDevice[] = [];
  const seen = new Set<string>();
  for (const item of rawDevices) {
    const row = record(item), id = record(row.identification), site = record(id.site);
    const key = string(id.id);
    if (!key || seen.has(key)) throw new Error('UISP retornou equipamentos sem ID único.');
    seen.add(key);
    const tags = tagsOf(row, id, record(row.meta));
    tagsAvailable ||= tags.available;
    const device = { id: key, name: string(id.displayName) || string(id.name) || string(id.hostname) || key,
      model: string(id.modelName) || string(id.model), type: string(id.type), state: state(id.status),
      tags: tags.tags, last_seen: string(record(row.overview).lastSeen) || null, is_radio: isRadio(id) };
    const parent = sites.get(string(site.id));
    if (parent) parent.devices.push(device);
    else unassigned.push(device);
  }
  const allSites = [...sites.values()];
  const devices = [...allSites.flatMap((site) => site.devices), ...unassigned];
  const counts = { sites: allSites.length, sites_offline: allSites.filter((s) => s.state === 'offline').length,
    devices: devices.length, online: 0, offline: 0, inactive: 0, unknown: 0 };
  for (const device of devices) counts[device.state]++;
  return { counts, tags_available: tagsAvailable, sites: allSites, unassigned };
}
