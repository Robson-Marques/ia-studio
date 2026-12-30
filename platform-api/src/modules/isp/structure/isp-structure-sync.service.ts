import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ConnectionStatus, IspStructureSyncConfig } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { IspStructureService } from './isp-structure.service';

type Row = Record<string, unknown>;
const fields = ['ativo', 'id_filial', 'id_planejamento_analitico', 'descricao', 'cep', 'endereco',
  'numero', 'complemento', 'bairro', 'id_cidade', 'referencia', 'observacao', 'latitude', 'longitude'];
const marker = (id: string) => '[IASTUDIO-STRUCTURE:' + id + ']';
const nameKey = (name: unknown) => String(name ?? '').trim().toLocaleLowerCase('pt-BR');
function numericId(value: unknown, label: string): string {
  const s = String(value ?? '').trim();
  if (!/^[1-9]\d*$/.test(s)) throw new BadRequestException(label + ' inválido.');
  return s;
}
function rowId(row: Row): string { return String(row.id ?? ''); }
function fullPayload(row: Row): Row {
  const result: Row = {};
  for (const field of fields) result[field] = row[field] ?? '';
  return result;
}

@Injectable()
export class IspStructureSyncService {
  constructor(private readonly db: PrismaService, private readonly connections: ConnectionsRepository,
    private readonly integration: ConnectionsService, private readonly uisp: IspStructureService) {}

  private async connection(id: string, provider: string) {
    const c = await this.connections.findById(id);
    if (!c || c.provider_key !== provider || c.status !== ConnectionStatus.ACTIVE)
      throw new BadRequestException('Selecione uma conexão ' + provider.toUpperCase() + ' ativa.');
  }

  async options() {
    const rows = await this.connections.findAll({ providerKey: 'ixc', status: ConnectionStatus.ACTIVE });
    return rows.map(({ id, name }) => ({ id, name }));
  }

  async lookupOptions(ixcId: string, kind: string, search = '', rawPage = '1', selectedId = '') {
    await this.connection(ixcId, 'ixc');
    if (!['filiais', 'cidades', 'assuntos', 'setores', 'os_setores'].includes(kind)) throw new BadRequestException('Tipo de cadastro inválido.');
    const page = Number(rawPage);
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000) throw new BadRequestException('Página inválida.');
    const query = String(search).trim().slice(0, 80);
    const table = kind === 'filiais' ? 'filial' : kind === 'cidades' ? 'cidade' : kind === 'assuntos' ? 'su_oss_assunto' : kind === 'os_setores' ? 'empresa_setor' : 'su_ticket_setor';
    const field = kind === 'filiais' ? 'fantasia' : kind === 'assuntos' ? 'assunto' : ['setores', 'os_setores'].includes(kind) ? 'setor' : 'nome';
    const size = kind === 'filiais' ? '200' : '50';
    const id = selectedId ? numericId(selectedId, 'Cadastro') : '';
    const remoteQuery = kind !== 'filiais' ? query : '';
    const result = await this.integration.execute(ixcId, 'ixc.listar', {
      tabela: table, qtype: table + '.' + (id ? 'id' : remoteQuery ? field : 'id'),
      query: id || remoteQuery || '0', oper: id ? '=' : remoteQuery ? 'L' : '>',
      page: id ? '1' : String(page), rp: size, sortname: table + '.' + field, sortorder: 'asc',
    }) as { data?: Row[] };
    if (!Array.isArray(result?.data)) throw new Error('O IXC retornou uma lista inválida.');
    const rows = result.data;
    const options = rows.filter((r) => kind !== 'filiais' || (String(r.ativo ?? 'S').toUpperCase() === 'S'
      && (!query || [r.fantasia, r.razao].some((v) => String(v ?? '').toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR'))))))
      .map((r) => {
        const code = rowId(r);
        const name = kind === 'filiais' ? [...new Set([r.fantasia, r.razao].filter(Boolean).map(String))].join(' · ')
          : String(r[field] || r.descricao || r.nome || '');
        const uf = String(r.uf ?? '').trim();
        const ibge = String(r.cod_ibge ?? '');
        const states: Record<string, string> = { '11':'RO','12':'AC','13':'AM','14':'RR','15':'PA','16':'AP','17':'TO',
          '21':'MA','22':'PI','23':'CE','24':'RN','25':'PB','26':'PE','27':'AL','28':'SE','29':'BA',
          '31':'MG','32':'ES','33':'RJ','35':'SP','41':'PR','42':'SC','43':'RS','50':'MS','51':'MT','52':'GO','53':'DF' };
        const state = /^[A-Z]{2}$/i.test(uf) ? uf.toUpperCase() : states[ibge.slice(0, 2)] ?? '';
        return { id: code, name: name + (kind === 'cidades' && state ? ' / ' + state : '') };
      }).filter((r) => /^[1-9]\d*$/.test(r.id) && r.name.trim());
    return { options, has_more: !id && rows.length >= Number(size) };
  }

  async config(uispId: string) {
    await this.connection(uispId, 'uisp');
    const config = await this.db.ispStructureSyncConfig.findUnique({ where: { uisp_id: uispId } });
    if (!config) return { config: null };
    const { lease_token, lease_until, ...safe } = config;
    return { config: { ...safe, running: !!lease_until && lease_until > new Date() } };
  }

  async save(uispId: string, input: Row) {
    await this.connection(uispId, 'uisp');
    const ixcId = String(input.ixc_id ?? '');
    await this.connection(ixcId, 'ixc');
    const filial = numericId(input.filial_id, 'Filial');
    const cidade = numericId(input.cidade_id, 'Cidade');
    if (typeof input.enabled !== 'boolean') throw new BadRequestException('Informe enabled.');
    const old = await this.db.ispStructureSyncConfig.findUnique({ where: { uisp_id: uispId } });
    if (old?.ixc_id !== undefined && old.ixc_id !== ixcId && old.tickets_enabled)
      throw new ConflictException('Desative a abertura de chamados antes de trocar o IXC.');
    const data = { ixc_id: ixcId, filial_id: filial, cidade_id: cidade, enabled: input.enabled };
    if (!old) await this.db.ispStructureSyncConfig.create({ data: { uisp_id: uispId, ...data } });
    else if (old.enabled && !input.enabled && old.ixc_id === ixcId && old.filial_id === filial && old.cidade_id === cidade) {
      await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId }, data: { enabled: false } });
    }
    else {
      const token = await this.acquire(uispId);
      try {
        const current = await this.db.ispStructureSyncConfig.findUniqueOrThrow({ where: { uisp_id: uispId } });
        if (current.ixc_id !== ixcId && await this.db.ispStructureBinding.count({ where: { uisp_id: uispId } }))
          throw new ConflictException('Esta conexão já possui vínculos históricos com outro IXC.');
        await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, lease_token: token }, data });
      } finally {
        await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, lease_token: token },
          data: { lease_token: null, lease_until: null } });
      }
    }
    if (input.enabled && !old?.enabled) {
      // A primeira varredura começa na ativação. O cron retoma em caso de falha.
      void this.sync(uispId, true).catch(() => undefined);
    }
    return this.config(uispId);
  }

  private async requireConfig(uispId: string): Promise<IspStructureSyncConfig> {
    const config = await this.db.ispStructureSyncConfig.findUnique({ where: { uisp_id: uispId } });
    if (!config) throw new BadRequestException('Configure a integração de estruturas primeiro.');
    await this.connection(uispId, 'uisp');
    await this.connection(config.ixc_id, 'ixc');
    return config;
  }

  private async listRemote(ixcId: string, lease?: { uispId: string; token: string }): Promise<Row[]> {
    const rows: Row[] = [];
    const seen = new Set<string>();
    for (let page = 1; page <= 100; page++) {
      if (lease) await this.renew(lease.uispId, lease.token);
      const result = await this.integration.execute(ixcId, 'estrutura.listar', { page: String(page) }) as { data?: unknown; total?: unknown };
      if (!Array.isArray(result?.data)) throw new Error('Listagem de estruturas IXC inválida.');
      for (const row of result.data as Row[]) {
        const id = rowId(row);
        if (!/^[1-9]\d*$/.test(id) || seen.has(id)) throw new Error('Paginação de estruturas IXC inválida.');
        seen.add(id); rows.push(row);
      }
      const total = Number(result.total);
      if (result.total !== undefined && Number.isFinite(total) && total > rows.length) {
        if (!result.data.length) throw new Error('Listagem IXC incompleta.');
        continue;
      }
      if (result.data.length < 200 || (Number.isFinite(total) && total === rows.length)) return rows;
    }
    throw new Error('Limite de páginas IXC atingido. Sincronização interrompida.');
  }

  private async remoteById(ixcId: string, id: string): Promise<Row> {
    numericId(id, 'ID da estrutura');
    const result = await this.integration.execute(ixcId, 'estrutura.listar', { id }) as { data?: Row[] };
    const row = result?.data?.find((r) => rowId(r) === id);
    if (!row) throw new BadRequestException('Estrutura não encontrada no IXC.');
    return row;
  }

  private payload(config: IspStructureSyncConfig, site: { name: string; address?: string | null; latitude: string | null; longitude: string | null }, bindingId: string): Row {
    return { ativo: 'S', id_filial: config.filial_id, id_cidade: config.cidade_id, descricao: site.name,
      id_planejamento_analitico: '', cep: '', endereco: site.address ?? '', numero: '', complemento: '', bairro: '',
      referencia: '', observacao: marker(bindingId), latitude: site.latitude ?? '', longitude: site.longitude ?? '' };
  }

  private async acquire(uispId: string) {
    const token = randomUUID();
    const now = new Date();
    const result = await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId,
      OR: [{ lease_until: null }, { lease_until: { lt: now } }] },
      data: { lease_token: token, lease_until: new Date(Date.now() + 120000) } });
    if (!result.count) throw new ConflictException('Sincronização de estruturas já está em execução.');
    return token;
  }

  private async renew(uispId: string, token: string) {
    const result = await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, lease_token: token, enabled: true,
      lease_until: { gt: new Date() } }, data: { lease_until: new Date(Date.now() + 120000) } });
    if (!result.count) throw new ConflictException('Sincronização desativada ou execução sem exclusividade.');
  }

  async sync(uispId: string, automatic = false) {
    let config = await this.requireConfig(uispId);
    const skipped = { skipped: true, created: 0, confirmed: 0, inactivated: 0, waiting: 0 };
    if (automatic && !config.enabled) return skipped;
    const token = await this.acquire(uispId);
    const counts = { created: 0, confirmed: 0, inactivated: 0, waiting: 0 };
    const errors: string[] = [];
    const report = (site: string, error: unknown) => {
      if (errors.length < 10) errors.push(site + ': ' + (error instanceof Error ? error.message : 'Falha na sincronização.'));
    };
    try {
      config = await this.requireConfig(uispId);
      if (automatic && !config.enabled) return skipped;
      const snapshot = await this.uisp.analyze(uispId);
      await this.renew(uispId, token);
      let remote = await this.listRemote(config.ixc_id, { uispId, token });
      const bindings = await this.db.ispStructureBinding.findMany({ where: {
        uisp_id: uispId, ixc_id: config.ixc_id, active_key: { not: null } } });
      const allBindings = await this.db.ispStructureBinding.findMany({ where: { ixc_id: config.ixc_id } });
      const claimed = new Set(allBindings.map((b) => b.ixc_structure_id).filter(Boolean));
      const current = new Map(bindings.map((b) => [b.site_id, b]));
      const present = new Set(snapshot.sites.map((s) => s.id));
      const nameCounts = new Map<string, number>();
      for (const site of snapshot.sites) nameCounts.set(nameKey(site.name), (nameCounts.get(nameKey(site.name)) ?? 0) + 1);
      for (const site of snapshot.sites) {
        await this.renew(uispId, token);
        try {
          let binding = current.get(site.id);
          if (!binding) {
            if (nameCounts.get(nameKey(site.name)) !== 1)
              throw new ConflictException('Há sites UISP com o mesmo nome: ' + site.name + '. Corrija os nomes na origem.');
            const matches = remote.filter((r) => String(r.ativo).toUpperCase() === 'S' && nameKey(r.descricao) === nameKey(site.name));
            if (matches.length > 1) throw new ConflictException('Há estruturas IXC ativas com o mesmo nome: ' + site.name + '. Corrija a duplicidade no IXC.');
            const match = matches[0];
            if (match && claimed.has(rowId(match))) {
              // O site anterior precisa ser retirado antes de criar uma nova geração.
              counts.waiting++; continue;
            }
            if (match && String(match.observacao ?? '').includes('[IASTUDIO-STRUCTURE:'))
              throw new ConflictException('Estrutura IXC com vínculo de outra sincronização: ' + rowId(match));
            binding = await this.db.ispStructureBinding.create({ data: { uisp_id: uispId, ixc_id: config.ixc_id,
              site_id: site.id, site_name: site.name, active_key: uispId + ':' + config.ixc_id + ':' + site.id,
              ...(match ? { ixc_structure_id: rowId(match), state: 'ACTIVE' } : {}) } });
            if (match) claimed.add(rowId(match));
          }
          if (binding.state === 'INACTIVE') {
            await this.db.ispStructureBinding.update({ where: { id: binding.id }, data: { active_key: null, retired_at: new Date() } });
            counts.waiting++; continue;
          }
          if (binding.ixc_structure_id) {
            const linked = remote.find((r) => rowId(r) === binding!.ixc_structure_id);
            if (!linked)
              throw new Error('Estrutura IXC vinculada não encontrada: ' + binding.ixc_structure_id);
            if (String(linked.ativo).toUpperCase() === 'N') {
              await this.db.ispStructureBinding.update({ where: { id: binding.id }, data: {
                state: 'INACTIVE', active_key: null, retired_at: new Date() } });
              counts.waiting++; continue;
            }
            if (String(linked.ativo).toUpperCase() !== 'S')
              throw new Error('Estado da estrutura IXC não reconhecido: ' + binding.ixc_structure_id);
            // Preenche apenas campos vazios. Endereços mantidos pela equipe no
            // IXC permanecem intactos, inclusive em vínculos preexistentes.
            const location: Row = { endereco: site.address, latitude: site.latitude, longitude: site.longitude };
            const supplied = Object.entries(location).filter(([, value]) => value !== null && value !== undefined && value !== '');
            if (supplied.length) {
              const row = await this.remoteById(config.ixc_id, binding.ixc_structure_id);
              const changes: Row = {};
              for (const [field, value] of supplied) {
                if (!(field in row)) throw new Error('IXC não retornou o campo ' + field + ' da estrutura.');
                if (row[field] === null || String(row[field]).trim() === '') changes[field] = value;
              }
              if (Object.keys(changes).length) {
                if (['ativo', 'id_filial', 'id_cidade', 'descricao'].some((field) => !(field in row)))
                  throw new Error('IXC retornou uma estrutura incompleta; localização preservada para revisão.');
                const preserved = Object.fromEntries(fields.filter((field) => field in row).map((field) => [field, row[field]]));
                await this.integration.execute(config.ixc_id, 'ixc.editar', { tabela: 'estrutura', id: binding.ixc_structure_id,
                  dados: { ...preserved, ...changes } });
                const confirmed = await this.remoteById(config.ixc_id, binding.ixc_structure_id);
                if (Object.keys(changes).some((field) => confirmed[field] === null || confirmed[field] === undefined || String(confirmed[field]).trim() === ''))
                  throw new Error('IXC não confirmou o preenchimento da localização.');
              }
            }
            await this.db.ispStructureBinding.update({ where: { id: binding.id }, data: { missing_count: 0, site_name: site.name } });
            counts.confirmed++; continue;
          }
          // O marcador permite recuperar uma inserção aceita antes de uma falha local.
          let found = remote.filter((r) => String(r.observacao ?? '').includes(marker(binding!.id)));
          if (found.length > 1) throw new Error('Marcador duplicado no IXC: ' + binding.id);
          if (!found.length) {
            const response = await this.integration.execute(config.ixc_id, 'ixc.inserir', {
              tabela: 'estrutura', dados: this.payload(config, site, binding.id) }) as Row;
            const id = String(response?.id ?? response?.id_gerado ?? '');
            if (/^[1-9]\d*$/.test(id)) {
              const saved = await this.remoteById(config.ixc_id, id);
              if (!String(saved.observacao ?? '').includes(marker(binding.id)))
                throw new Error('O IXC não confirmou o marcador da estrutura criada. Vínculo pendente.');
              found = [saved];
              remote.push(saved);
            }
            else {
              remote = await this.listRemote(config.ixc_id, { uispId, token });
              found = remote.filter((r) => String(r.observacao ?? '').includes(marker(binding!.id)));
            }
            if (found.length !== 1) throw new Error('Não foi possível confirmar a estrutura criada. O vínculo ficará pendente.');
            counts.created++;
          }
          if (String(found[0].ativo ?? '').toUpperCase() === 'N') {
            await this.db.ispStructureBinding.update({ where: { id: binding.id }, data: {
              ixc_structure_id: rowId(found[0]), state: 'INACTIVE', active_key: null, retired_at: new Date() } });
            counts.waiting++; continue;
          }
          if (String(found[0].ativo ?? '').toUpperCase() !== 'S')
            throw new Error('Estado da estrutura IXC não reconhecido após a inserção.');
          await this.db.ispStructureBinding.update({ where: { id: binding.id }, data: {
            ixc_structure_id: rowId(found[0]), state: 'ACTIVE', missing_count: 0 } });
        } catch (error) {
          await this.renew(uispId, token);
          report(site.name, error);
        }
      }
      for (const binding of bindings.filter((b) => !present.has(b.site_id))) {
        await this.renew(uispId, token);
        try {
          const missing = binding.missing_count + 1;
          if (missing < 2) {
            await this.db.ispStructureBinding.update({ where: { id: binding.id }, data: { missing_count: missing } });
            counts.waiting++; continue;
          }
          // Uma inserção pode ter sido aceita antes de o ID ser gravado localmente.
          let remoteId = binding.ixc_structure_id;
          if (!remoteId) {
            const matches = remote.filter((r) => String(r.observacao ?? '').includes(marker(binding.id)));
            if (matches.length > 1) throw new Error('Marcador duplicado no IXC: ' + binding.id);
            remoteId = matches[0] ? rowId(matches[0]) : null;
          }
          if (remoteId && binding.state !== 'INACTIVE') {
            const row = await this.remoteById(config.ixc_id, remoteId);
            if (String(row.ativo).toUpperCase() !== 'N') {
              await this.integration.execute(config.ixc_id, 'ixc.editar', { tabela: 'estrutura', id: remoteId,
                dados: { ...fullPayload(row), ativo: 'N' } });
              const confirmed = await this.remoteById(config.ixc_id, remoteId);
              if (String(confirmed.ativo).toUpperCase() !== 'N')
                throw new Error('IXC ainda não confirmou a inativação da estrutura ' + remoteId);
            }
            counts.inactivated++;
          }
          await this.db.ispStructureBinding.update({ where: { id: binding.id }, data: {
            ixc_structure_id: remoteId, state: 'INACTIVE', active_key: null, missing_count: missing, retired_at: new Date() } });
        } catch (error) {
          await this.renew(uispId, token);
          report(binding.site_name, error);
        }
      }
      await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, lease_token: token },
        data: { last_run_at: new Date(), last_result: counts, last_error: errors.length ? errors.join(' | ').slice(0, 500) : null } });
      return counts;
    } catch (error) {
      const currentConfig = await this.db.ispStructureSyncConfig.findUnique({ where: { uisp_id: uispId } });
      if (automatic && currentConfig && !currentConfig.enabled) return skipped;
      const message = error instanceof Error ? error.message : 'Falha na sincronização.';
      await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, lease_token: token },
        data: { last_run_at: new Date(), last_error: message.slice(0, 500) } });
      throw error;
    } finally {
      await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, lease_token: token },
        data: { lease_token: null, lease_until: null } });
    }
  }

}
