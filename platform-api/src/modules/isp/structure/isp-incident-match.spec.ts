import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { matchIncidentObservation } from './isp-incident-match';
import { networkIncidentObservations } from './isp-pop.logic';
import type { RadioObservation } from './isp-radio-monitor.repository';

const device: RadioObservation = { id: 'new', name: 'AP PADRINHO CAUÃ', site_id: 's1', site_name: 'POP PADRINHO CAUÃ',
  state: 'online', model: '', type: '', tags: [], last_seen: null, is_radio: true };
const incident = { device_id: 'old', device_name: 'AP PADRINHO CAUA', site_id: 's1', site_name: 'POP PADRINHO CAUÃ', kind: 'LEGACY' };
const match = (i: typeof incident, devices: RadioObservation[]) => matchIncidentObservation(i, devices, networkIncidentObservations(devices));

test('reconhece retorno pelo nome inequívoco no mesmo site e pelo ID legado', () => {
  assert.equal(match(incident, [device])?.state, 'online');
  assert.equal(match({ ...incident, device_id: 'ap:new' }, [device])?.id, 'new');
  assert.equal(match(incident, [{ ...device, state: 'offline' }])?.state, 'offline');
  assert.equal(match(incident, [{ ...device, site_id: 'other' }]), undefined);
  assert.equal(match(incident, [device, { ...device, id: 'duplicate' }]), undefined);
  assert.equal(match(incident, []), undefined);
});
