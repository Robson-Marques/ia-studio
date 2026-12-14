import { Logger } from '@nestjs/common';
import { DiscoveredResource, ProviderContext } from '../../../../../shared/integration/provider.interface';
import { IxcListParams } from '../ixc.helpers';
import { firstLabel } from './_helpers';
import { ixcList } from './_http';
import { MAX_PAGES, PAGE_SIZE } from './_constants';
export class IxcTableOperations {
  private readonly logger = new Logger(IxcTableOperations.name);
  // ─── Transporte ─────────────────────────────────────
  /**
   * Listagem paginada ate o fim. `rp` sozinho TRUNCA em silencio: pedir 1000 num
   * bairro com 1200 clientes devolve 1000 e nenhum aviso — a mesma familia de
   * falha muda do `IN` grande e do `online` mal lido. Percorre as paginas ate vir
   * menos que uma pagina cheia, com teto (MAX_PAGES) pra nao varrer a base toda
   * quando o escopo e largo demais; ao bater no teto, avisa no log.
   */
  async listAll(
    ctx: ProviderContext,
    token: string,
    tabela: string,
    params: IxcListParams,
  ): Promise<Record<string, unknown>[]> {
    const rp = params.rp ?? String(PAGE_SIZE);
    const out: Record<string, unknown>[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const rows = await ixcList(ctx, token, tabela, { ...params, page: String(page), rp });
      out.push(...rows);
      if (rows.length < Number(rp)) return out;
    }
    this.logger.warn(
      `IXC: "${tabela}" atingiu o teto de ${MAX_PAGES} páginas — escopo largo demais, resultado truncado.`,
    );
    return out;
  }
  async discoverList(
    ctx: ProviderContext,
    token: string,
    tabela: string,
    kind: string,
    labelKeys: string[],
  ): Promise<DiscoveredResource[]> {
    try {
      const rows = await ixcList(ctx, token, tabela, {
        page: '1',
        rp: '200',
        sortname: `${tabela}.id`,
        sortorder: 'asc',
      });
      return rows.map((row, i) => {
        const id = String(row['id'] ?? i);
        const name = firstLabel(row, labelKeys) ?? `(sem nome) #${id}`;
        return { kind, id, name, meta: row };
      });
    } catch {
      // discover nunca derruba a UI — recurso indisponivel = lista vazia.
      return [];
    }
  }
}
