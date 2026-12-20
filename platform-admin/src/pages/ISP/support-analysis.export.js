const STATUS_OPEN = new Set(['A']);

/** Builds the single external-analysis artifact without inventing conclusions. */
export function buildSupportAnalysisJsonPayload(analysis) {
  const evidence = analysis?.evidence && typeof analysis.evidence === 'object' ? analysis.evidence : {};
  const allOrders = Array.isArray(evidence.orders) ? evidence.orders : [];
  const history = evidence.customer_history && typeof evidence.customer_history === 'object'
    ? evidence.customer_history : {};
  const historyLinks = Array.isArray(history.records) ? history.records : [];
  const catalogs = Array.isArray(evidence.all_subject_catalogs) ? evidence.all_subject_catalogs : [];
  const period = evidence.period || {};
  const originalSchema = evidence.schema_version || null;
  const currentCollection = String(originalSchema) === '5.0';
  const legacyEvidence = !['3.0', '4.0', '5.0'].includes(String(originalSchema));
  const recordedLookbackDays = Number(history.lookback_days ?? period.lookback_days);
  const lookbackDays = currentCollection ? 30 : ([30, 60, 90].includes(recordedLookbackDays) ? recordedLookbackDays : 60);
  const collectionAt = evidence?.filters?.extraction_cutoff_at || evidence.generated_at || analysis?.completed_at || null;
  const financialEvidence = evidence.quadro_financeiro_cliente && typeof evidence.quadro_financeiro_cliente === 'object'
    ? exportFinancialEvidence(evidence.quadro_financeiro_cliente)
    : {
      schema_version: 'newnet-ixc-support-financial/1.0',
      status: 'not_collected',
      collected_at: null,
      clientes: [],
      limitacoes: ['Esta execução não tem evidência financeira persistida. Execuções criadas antes do schema 4.0 não consultaram cliente_contrato nem fn_areceber.'],
    };
  const periodStart = period.start || null;
  const periodEndExclusive = period.end_exclusive || null;
  const isOpen = (order) => STATUS_OPEN.has(String(order.status_atual ?? order.source_fields?.status ?? '').trim().toUpperCase());
  const inPeriod = (order) => Boolean(order.activity_in_month?.opened
    || order.activity_in_month?.closed || order.activity_in_month?.changed || order.activity_in_month?.planned
    || order.activity_in_month?.changed_fields?.length || order.activity_in_month?.planned_fields?.length);

  const mainOrders = currentCollection ? allOrders : allOrders.filter((order) => inPeriod(order) || isOpen(order));
  if (currentCollection) validateMainOrders(mainOrders, period);
  const mainKeys = new Set(mainOrders.map(orderKey));
  const historyByKey = new Map();
  const relations = [];
  const relatedEvidence = evidence.cancelamentos_e_retiradas_relacionados
    && typeof evidence.cancelamentos_e_retiradas_relacionados === 'object'
    ? evidence.cancelamentos_e_retiradas_relacionados : {};
  const relatedRecords = Array.isArray(relatedEvidence.records) ? relatedEvidence.records : [];
  const relatedByKey = new Map(relatedRecords.filter((order) => !mainKeys.has(orderKey(order)))
    .map((order) => [orderKey(order), order]));
  const relatedRelations = [...relatedByKey.values()].map((order) => ({
    conexao_ixc_id: order.connection_id,
    id_os_relacionada: order.id,
    id_cliente: order.id_cliente,
    id_contrato_kit: order.id_contrato_kit,
    id_login: order.id_login,
    id_assunto: order.id_assunto,
    assunto: order.assunto,
    os_principais_relacionadas: order.primary_order_refs || [],
    ligacao_por_ids: order.link_assessment,
    registro_original_em: 'cancelamentos_e_retiradas_relacionados.registros_unicos',
  }));

  for (const link of historyLinks) {
    const linkedOrders = Array.isArray(link.historical_orders) ? link.historical_orders : [];
    if (!linkedOrders.length) {
      relations.push({
        conexao_ixc_id: link.connection_id,
        os_principal_id: link.primary_order_id,
        os_principal_id_cliente: link.primary_id_cliente ?? link.id_cliente,
        os_principal_data_abertura: link.primary_data_abertura ?? null,
        historico_janela_inicio: link.window_start,
        historico_data_limite_local_inclusiva: link.window_end || link.extraction_date_through || null,
        coleta_cortada_em: link.extraction_cutoff_at || collectionAt,
        os_historica_id: null,
        collection_status: link.collection_status,
        limitacao: link.limitation,
      });
    }
    for (const order of linkedOrders) {
      const key = orderKey(order);
      if (!historyByKey.has(key)) historyByKey.set(key, order);
      relations.push({
        conexao_ixc_id: link.connection_id,
        os_principal_id: link.primary_order_id,
        os_principal_id_cliente: link.primary_id_cliente ?? link.id_cliente,
        os_principal_data_abertura: link.primary_data_abertura ?? null,
        historico_janela_inicio: link.window_start,
        historico_data_limite_local_inclusiva: link.window_end || link.extraction_date_through || null,
        coleta_cortada_em: link.extraction_cutoff_at || collectionAt,
        os_historica_id: order.id,
        os_historica_conexao_ixc_id: order.connection_id,
        os_historica_id_cliente: order.id_cliente,
        relacao_por_data: order.relation_to_primary,
        dias_entre_aberturas: order.days_from_primary_opening,
        collection_status: link.collection_status,
        limitacao: link.limitation,
        registro_original_em: mainKeys.has(key) ? 'ordens_principais_fechadas' : 'historico_tecnico_clientes.registros_unicos',
      });
    }
  }

  const historicalOrders = [...historyByKey.entries()]
    .filter(([key]) => !mainKeys.has(key))
    .map(([, order]) => sourceOrder(order, null));
  const mainPayload = mainOrders.map((order) => sourceOrder(order, subjectName(catalogs, order.connection_id, order.id_assunto)));
  const relatedPayload = [...relatedByKey.values()].map(sourceRelatedOrder);
  const historyOrderKeys = new Set([...historyByKey.keys()]);
  const historyOnlyCount = [...historyOrderKeys].filter((key) => !mainKeys.has(key)).length;
  const queryRows = number(evidence.coverage?.queried_rows);
  const historyQueryRows = number(history.queried_rows);
  const structureQueryRows = number(evidence.structure_collection?.queried_rows);
  const allUniqueKeys = new Set([...allOrders.map(orderKey), ...historyOrderKeys]);
  const uniqueCollectedCount = new Set(allOrders.map(orderKey)).size;
  const statusCounts = countBy(mainOrders, (order) => String(order.status_atual ?? order.source_fields?.status ?? '(vazio)'));
  const openedInPeriod = mainOrders.filter((order) => order.activity_in_month?.opened).length;
  const closedInPeriod = mainOrders.filter((order) => order.activity_in_month?.closed).length;
  const otherMovements = mainOrders.filter((order) => order.activity_in_month?.changed || order.activity_in_month?.planned
    || order.activity_in_month?.changed_fields?.length || order.activity_in_month?.planned_fields?.length).length;
  const structureEvidence = Array.isArray(evidence.structure_orders) ? evidence.structure_orders : [];
  const structureRecords = [];
  const structureMainRefs = new Map();
  const structureHistoryRefs = new Map();
  for (const order of mainPayload.filter((item) => item.id_cliente === '2' || hasStructureFields(item.campos_originais))) {
    structureMainRefs.set(`${order.conexao_ixc_id}\u0000${order.id_os}`, {
      conexao_ixc_id: order.conexao_ixc_id, id_os: order.id_os, registro_original_em: 'ordens_principais_fechadas',
    });
  }
  for (const entry of structureEvidence) {
    const fields = entry?.source_fields && typeof entry.source_fields === 'object' ? entry.source_fields : {};
    const id = first(fields.id, null);
    if (id === null) continue;
    const key = `${entry.connection_id || ''}\u0000${id}`;
    if (mainKeys.has(key)) {
      structureMainRefs.set(key, { conexao_ixc_id: entry.connection_id, id_os: id, registro_original_em: 'ordens_principais_fechadas' });
    } else if (historyByKey.has(key)) {
      structureHistoryRefs.set(key, { conexao_ixc_id: entry.connection_id, id_os: id, registro_original_em: 'historico_tecnico_clientes.registros_unicos' });
    } else {
      structureRecords.push({
        conexao_ixc_id: entry.connection_id,
        nome_conexao: entry.connection_name,
        id_os: id,
        id_cliente: first(fields.id_cliente, null),
        id_assunto: first(fields.id_assunto, null),
        campos_originais: fields,
        disponibilidade_dos_campos: entry.field_availability || null,
        registro_original_em: 'dados_de_estrutura.registros_completos',
      });
    }
  }
  const diagnosisIds = collectDiagnosisIds(mainPayload, historicalOrders);

  return {
    schema: `newnet-ixc-support-collection/${currentCollection ? '5.0' : originalSchema === '4.0' ? '4.0' : '3.0'}`,
    metadados_da_coleta: {
      schema_original_da_execucao: originalSchema,
      coletado_em: collectionAt,
      fuso_horario: evidence.timezone || 'America/Sao_Paulo',
      ano: analysis?.year ?? period.year ?? null,
      mes: analysis?.month ?? period.month ?? null,
      periodo_solicitado: { inicio: periodStart, fim: period.end || null, fim_exclusivo: periodEndExclusive },
      periodo_efetivamente_consultado: {
        inicio: period.covered_start || periodStart,
        fim: period.covered_end || period.end || null,
        fim_exclusivo: period.query_end_exclusive || periodEndExclusive,
        mes_completo: period.period_complete === true,
      },
      escopo_selecionado: analysis?.ixc_subject_id
        ? { conexao_ixc_id: analysis.ixc_connection_id, id_assunto: analysis.ixc_subject_id, assunto: analysis.ixc_subject_name }
        : { assunto: 'todos os assuntos das conexões IXC consultadas' },
      finalidade: 'Coleta de evidências do IXC para análise externa. Nenhuma análise por IA é executada nesta coleta.',
      ids: 'IDs operacionais originais do IXC preservados.',
    },
    filtros_e_cobertura: {
      filtros: {
        tabela_principal: 'su_oss_chamado',
        catalogo_assuntos: 'su_oss_assunto',
        assuntos: 'todos ou o assunto selecionado, conforme escopo da execução',
        atividade_periodo: currentCollection ? 'data_fechamento dentro do período selecionado [início inclusivo, fim exclusivo]' : 'campos de data consultados separadamente na execução legada',
        data_principal: currentCollection ? 'data_fechamento; data_abertura, ultima_atualizacao, agendamento e execução não substituem o fechamento' : 'conforme contrato da execução legada',
        status_de_encerramento: currentCollection ? 'somente status F; linhas com outro status são descartadas e contadas' : 'conforme contrato da execução legada',
        historico_tecnico_clientes: currentCollection
          ? 'todos os assuntos, por id_cliente, nos 30 dias anteriores à abertura e durante a execução da O.S. principal até seu fechamento'
          : `todos os assuntos do cliente conforme a janela e o corte registrados na execução legada (${lookbackDays} dias anteriores)`,
        chave_deduplicacao: 'connection_id IXC + su_oss_chamado.id',
        id_cliente_2: 'preservado; não excluído da coleta',
      },
    paginacao: {
      tamanho_da_pagina: 500,
      limite_de_linhas_por_filtro_de_coleta: 200000,
      ordenacao: 'ID crescente; leitura encerra na primeira página com menos registros que o tamanho configurado',
      observacao: 'As linhas consultadas e deduplicadas são informadas por fonte. A API do IXC não fornece total de páginas no envelope da resposta.',
    },
      quantidade_linhas_retornadas_em_consultas: queryRows,
      quantidade_os_unicas_na_coleta_principal: uniqueCollectedCount,
      quantidade_os_unicas_na_coleta_principal_e_historico: allUniqueKeys.size,
      quantidade_os_principais_exportadas: mainPayload.length,
      quantidade_os_principais_descartadas_por_status_nao_finalizado: number(evidence.coverage?.discarded_nonfinal_status_rows),
      quantidade_os_com_abertura_no_periodo: openedInPeriod,
      quantidade_os_com_data_de_fechamento_no_periodo: closedInPeriod,
      quantidade_os_com_outros_marcos_no_periodo: otherMovements,
      quantidade_os_historicas_unicas_fora_da_secao_principal: historyOnlyCount,
      quantidade_vinculos_historicos: relations.filter((relation) => relation.os_historica_id !== null).length,
      quantidade_consultas_de_historico_por_os_principal: historyLinks.length,
      quantidade_os_historicas_que_tambem_sao_principais: [...historyOrderKeys].filter((key) => mainKeys.has(key)).length,
      quantidade_os_de_cancelamento_ou_retirada_relacionadas: relatedPayload.length,
      linhas_consultadas_em_cancelamentos_e_retiradas: number(relatedEvidence.queried_rows),
      linhas_deduplicadas_em_cancelamentos_e_retiradas: number(relatedEvidence.deduplicated_rows),
      erros_em_cancelamentos_e_retiradas: number(relatedEvidence.source_errors),
      quantidade_os_estruturais_referenciadas: structureMainRefs.size + structureHistoryRefs.size + structureRecords.length,
      linhas_retornadas_por_fonte: {
        coleta_principal_su_oss_chamado: queryRows,
        historico_tecnico_clientes_su_oss_chamado: historyQueryRows,
        complemento_estrutura_su_oss_chamado: structureQueryRows,
        complemento_cancelamentos_e_retiradas_su_oss_chamado: number(relatedEvidence.queried_rows),
        soma_sem_deduplicar_consultas: queryRows + historyQueryRows + structureQueryRows + number(relatedEvidence.queried_rows),
      },
      quantidade_os_por_status_atual: statusCounts,
      tempos_de_atendimento: evidence.coverage?.duration_metrics ? {
        calculos_validos: evidence.coverage.duration_metrics.valid_order_count,
        calculos_com_horario_completo: evidence.coverage.duration_metrics.full_timestamp_order_count,
        duracoes_acima_de_30_dias: evidence.coverage.duration_metrics.exceptional_order_count,
        datas_invalidas_ou_fim_anterior_ao_inicio: evidence.coverage.duration_metrics.invalid_date_order_count,
        datas_ausentes: evidence.coverage.duration_metrics.missing_date_order_count,
        media_minutos_apenas_horarios_completos_ate_30_dias: evidence.coverage.duration_metrics.mean_duration_minutes,
        limite_de_excepcionalidade_dias: evidence.coverage.duration_metrics.exceptional_threshold_days,
      } : null,
      quantidade_de_transicoes_de_status: null,
      transicoes_de_status: 'indisponíveis: a fonte consultada fornece o estado atual e campos de data, mas não o log de cada alteração',
      linhas_deduplicadas: number(evidence.coverage?.deduplicated_rows),
      historico: {
        disponivel: history.available === true,
        completo: history.complete === true,
        consultado: number(history.queried_rows),
        linhas_deduplicadas: number(history.deduplicated_rows),
        erros_de_origem: number(history.source_errors),
        janela_anterior_dias: lookbackDays,
          data_limite_local_inclusiva: currentCollection ? null : localDate(collectionAt, evidence.timezone || 'America/Sao_Paulo'),
          inclui_os_abertas_durante_execucao_ate_fechamento: currentCollection,
      },
      estrutura: {
        disponivel: evidence.structure_collection?.available === true,
        os_unicas: structureMainRefs.size + structureHistoryRefs.size + structureRecords.length,
        consulta_complementar: structureQueryRows,
        linhas_deduplicadas: number(evidence.structure_collection?.deduplicated_rows),
        erros_de_origem: number(evidence.structure_collection?.source_errors),
      },
      cobertura_completa: !legacyEvidence && evidence.coverage?.complete === true && history.complete === true
        && (relatedEvidence.source_errors ?? 0) === 0,
      limitacoes_registradas: number(evidence.coverage?.errors),
    },
    ordens_principais_fechadas: mainPayload,
    historico_tecnico_clientes: {
      criterio: currentCollection
        ? `OS de todos os assuntos do mesmo id_cliente, desde ${lookbackDays} dias antes da abertura até o fechamento de cada OS principal; inclui OS abertas durante a execução e não amplia o total principal.`
        : `OS de todos os assuntos do mesmo id_cliente, entre ${lookbackDays} dias antes da abertura da OS principal e o fim da data local da coleta.`,
      registros_unicos: historicalOrders,
      registros_que_tambem_constam_em_ordens_principais: [...historyByKey.entries()]
        .filter(([key]) => mainKeys.has(key))
        .map(([, order]) => ({ conexao_ixc_id: order.connection_id, id_os: order.id, id_cliente: order.id_cliente })),
    },
    cancelamentos_e_retiradas_relacionados: {
      disponivel: relatedEvidence.available === true,
      estado_da_consulta: relatedEvidence.query_status || (relatedEvidence.available === true ? 'complete' : 'partial'),
      linhas_consultadas: number(relatedEvidence.queried_rows),
      registros_unicos: relatedPayload,
      quantidade_registros_unicos: relatedPayload.length,
      quantidade_registros_unicos_retornados_pela_origem: number(relatedEvidence.unique_records),
      linhas_deduplicadas: number(relatedEvidence.deduplicated_rows),
      erros_de_origem: number(relatedEvidence.source_errors),
      limitacao: relatedEvidence.limitation || null,
    },
    vinculos_entre_os: [...relations, ...relatedRelations],
    dados_de_estrutura: {
      origem: 'su_oss_chamado',
      cadastro_estrutural_id_cliente: '2',
      coleta_complementar: {
        disponivel: evidence.structure_collection?.available === true && !legacyEvidence,
        linhas_retornadas: number(evidence.structure_collection?.queried_rows),
        linhas_deduplicadas: number(evidence.structure_collection?.deduplicated_rows),
        erros_de_origem: number(evidence.structure_collection?.source_errors),
        limitacao: evidence.structure_collection?.limitation
          || (legacyEvidence ? 'Execução antiga: não há evidência de uma busca complementar dos registros do cadastro ID 2.' : null),
      },
      registros_completos: structureRecords,
      registros_ja_incluidos_em_ordens_principais: [...structureMainRefs.values()],
      registros_ja_incluidos_em_historico_tecnico_clientes: [...structureHistoryRefs.values()],
      outros_registros_principais_com_campos_de_estrutura: mainPayload
        .filter((order) => order.id_cliente !== '2' && hasStructureFields(order.campos_originais))
        .map((order) => ({ conexao_ixc_id: order.conexao_ixc_id, id_os: order.id_os, campos_de_estrutura_presentes: structureFieldNames(order.campos_originais) })),
    },
    quadro_financeiro_cliente: financialEvidence,
    catalogos_disponiveis: {
      conexoes: catalogs.map((catalog) => ({
        conexao_ixc_id: catalog.connection_id,
        coleta: catalog.collection_status || (legacyEvidence ? 'parcial' : 'completa'),
        limitacao: catalog.limitation || null,
      })),
      assuntos: catalogs.flatMap((catalog) => (catalog.subjects || []).map((subject) => ({
        conexao_ixc_id: catalog.connection_id,
        id_assunto: subject.id,
        nome: subject.name,
        campos_originais: subject.source_fields || null,
      }))),
      diagnosticos: {
        catalogo_consultado: false,
        codigos_referenciados_nas_os: diagnosisIds,
        limitacao: 'A resposta de leitura disponível não identificou uma consulta autorizada do catálogo de diagnósticos; IDs e descrições não foram inventados.',
      },
    },
    limitacoes_da_coleta: [
      ...(legacyEvidence ? [`Esta execução foi gerada no esquema ${originalSchema || 'desconhecido'} antes da coleta JSON 3.0; pode não conter todos os campos originais e não é considerada completa.`] : []),
      ...(period.period_complete === false ? ['O período termina na data da coleta e o mês ainda não foi totalmente coberto.'] : []),
      ...(history.complete === true ? [] : ['Histórico por cliente incompleto ou indisponível em uma ou mais conexões; ver filtros_e_cobertura.historico e vínculos sem registros.']),
      ...(evidence.structure_collection?.available === false ? [evidence.structure_collection.limitation || 'A consulta complementar do cadastro de estrutura ID 2 falhou.'] : []),
      ...(relatedEvidence.available === false ? [relatedEvidence.limitation || 'A consulta complementar de O.S. de cancelamento/retirada ficou indisponível ou parcial.'] : []),
      ...(number(evidence.coverage?.subject_catalog_errors) > 0 ? ['Um ou mais catálogos completos de assuntos não puderam ser consultados; confira catalogos_disponiveis.conexoes.'] : []),
      ...(financialEvidence.status === 'not_collected' ? financialEvidence.limitacoes : []),
      ...(financialEvidence.status === 'not_authorized' ? financialEvidence.limitacoes : []),
      ...(financialEvidence.status === 'partial' ? ['A coleta financeira ficou parcial; confira quadro_financeiro_cliente.clientes e suas limitações por fonte.'] : []),
      ...(financialEvidence.status !== 'not_collected' && financialEvidence.status !== 'not_authorized'
        ? financialEvidence.limitacoes || [] : []),
      'A linha de su_oss_chamado contém mensagem e resposta atuais da O.S.; não representa necessariamente toda a aba de interações/comentários.',
      'A origem consultada não fornece as transições de status (estado anterior, estado novo e operador); datas da própria linha não reconstroem esse log.',
      'O catálogo de diagnósticos não foi consultado. Os IDs de diagnóstico existentes são preservados nos campos originais das O.S.',
      'A última atualização não é tratada como data de abertura nem como evento de status.',
      'Campos não retornados, vazios ou preenchidos são distinguidos em disponibilidade_dos_campos de cada registro.',
    ],
  };
}

function exportFinancialEvidence(finance) {
  return {
    schema_versao: finance.schema_version || 'newnet-ixc-support-financial/1.0',
    status: finance.status || 'partial',
    coletado_em: finance.collected_at || null,
    regra_de_acionamento: finance.trigger_rule || null,
    selecao_de_titulos: finance.title_selection ? {
      modo: 'somente_abertos',
      criterios_ixc: finance.title_selection.filters.map((filter) => ({
        campo: `fn_areceber.${filter.field}`, operador: filter.operator, valor: filter.value,
      })),
      definicao: finance.title_selection.meaning,
    } : null,
    quantidade_os_acionadoras_financeiro: number(finance.trigger_order_count),
    quantidade_clientes_consultados: number(finance.customer_count),
    quantidade_linhas_cliente_contrato: number(finance.queried_contract_rows),
    quantidade_linhas_fn_areceber: number(finance.queried_title_rows),
    quantidade_titulos_unicos: number(finance.unique_title_count),
    titulos_repetidos_deduplicados: number(finance.deduplicated_title_rows),
    saldos_por_vencimento: finance.balance_by_due_date ? {
      estado: finance.balance_by_due_date.status,
      apurado_em: finance.balance_by_due_date.as_of,
      vencidos: {
        quantidade_titulos: number(finance.balance_by_due_date.overdue_open_title_count),
        valor_em_aberto: number(finance.balance_by_due_date.overdue_open_amount),
      },
      a_vencer_ou_no_vencimento: {
        quantidade_titulos: number(finance.balance_by_due_date.due_or_future_open_title_count),
        valor_em_aberto: number(finance.balance_by_due_date.due_or_future_open_amount),
      },
      sem_data_de_vencimento: {
        quantidade_titulos: number(finance.balance_by_due_date.missing_due_date_open_title_count),
        valor_em_aberto: number(finance.balance_by_due_date.missing_due_date_open_amount),
      },
      regra: finance.balance_by_due_date.formula,
    } : null,
    situacao_na_data_da_coleta: {
      instante: finance.collected_at || null,
      semantica: 'Snapshot dos campos retornados pelo IXC no instante da coleta; não reconstrói saldos ou status em datas históricas.',
    },
    historico_de_movimentacoes: finance.payment_history || {
      available: false,
      source: null,
      reason: 'A fonte de movimentações/baixas não foi documentada para leitura.',
    },
    clientes: (finance.customers || []).map(exportFinancialCustomer),
    limitacoes: finance.limitations || [],
  };
}

function exportFinancialCustomer(customer) {
  const contractRecords = customer.contratos?.records || [];
  const titleRecords = customer.titulos?.records || [];
  const contractById = new Map(contractRecords.map((record) => [String(record.id), record]));
  const titleContract = (record) => {
    const ids = [...new Set([
      positiveIxcId(record.source_fields?.id_contrato),
      positiveIxcId(record.source_fields?.id_contrato_principal),
      positiveIxcId(record.source_fields?.id_contrato_avulso),
    ].filter(Boolean))];
    return ids.length === 1 ? ids[0] : null;
  };
  const titlesByContract = new Map();
  for (const title of titleRecords) {
    const contractId = titleContract(title);
    const key = contractId === null ? '(sem_id_de_contrato)' : String(contractId);
    const group = titlesByContract.get(key) || { id_contrato: contractId, titulos: [], title_ids: new Set() };
    group.titulos.push(title);
    group.title_ids.add(String(title.id));
    titlesByContract.set(key, group);
  }
  const relatedOrders = customer.os_relacionadas_do_cliente || [];
  const contractGroups = [...titlesByContract.values()].map((group) => {
    const contract = group.id_contrato === null ? null : contractById.get(String(group.id_contrato)) || null;
    const titleIds = group.title_ids;
    const orderRefs = relatedOrders.filter((order) => order.id_contrato_kit === String(group.id_contrato)
      || (order.id_receber && titleIds.has(String(order.id_receber))));
    return {
      id_contrato: group.id_contrato,
      contrato_encontrado_em_cliente_contrato: group.id_contrato === null ? null : Boolean(contract),
      contrato: contract ? exportFinancialRecord(contract, 'id_contrato') : null,
      ids_titulos: [...titleIds],
      os_relacionadas: orderRefs.map(exportFinancialOrderRef),
    };
  });
  const titles = titleRecords.map((record) => ({
    ...exportFinancialRecord(record, 'id_titulo'),
    id_contrato: first(record.source_fields?.id_contrato, null),
    id_contrato_principal: first(record.source_fields?.id_contrato_principal, null),
    id_contrato_avulso: first(record.source_fields?.id_contrato_avulso, null),
  }));
  return {
    conexao_ixc_id: customer.connection_id,
    nome_conexao: customer.connection_name,
    id_cliente: customer.id_cliente,
    status_da_coleta: customer.status,
    ordens_acionadoras: (customer.ordens_acionadoras || customer.os_com_referencia_financeira || []).map(exportFinancialOrderRef),
    os_relacionadas_do_cliente: relatedOrders.map(exportFinancialOrderRef),
    contratos: exportFinancialQuery(customer.contratos, 'id_contrato'),
    titulos: exportFinancialQuery(customer.titulos, 'id_titulo'),
    grupos_por_contrato: contractGroups,
    pagamentos_e_baixas: titleRecords.map((record) => ({
      id_titulo: record.id,
      id_cliente: record.id_cliente,
      id_contrato: titleContract(record),
      campos_de_pagamento_e_baixa: Object.fromEntries(
        ['status', 'valor', 'valor_aberto', 'valor_recebido', 'pagamento_valor', 'pagamento_data', 'credito_data', 'baixa_data', 'baixa_id_operador', 'cancelamento_id_operador', 'valor_juros', 'valor_multas', 'desconto_condicional_valor', 'valor_cancelado', 'estornado', 'recebido_via_pix', 'recebido_por_recorrencia', 'status_cobranca', 'tipo_recebimento', 'forma_recebimento', 'id_conta', 'id_saida']
          .filter((field) => Object.prototype.hasOwnProperty.call(record.source_fields || {}, field))
          .map((field) => [field, record.source_fields[field]]),
      ),
      semantica: 'Valores e datas atuais do registro do título; não representam o histórico completo de movimentações.',
    })),
    vinculos_os_titulo: (customer.vinculos_os_titulo || []).map((link) => ({
      ...link,
      os_ref: link.os_ref,
    })),
    referencias_de_renegociacao: titleRecords.flatMap((record) => {
      const fields = record.source_fields || {};
      const oldRef = first(fields.id_renegociacao, null);
      const newRef = first(fields.id_renegociacao_novo, null);
      const hasRenegotiation = oldRef || newRef || fields.titulo_renegociado || fields.tipo_renegociacao;
      return hasRenegotiation ? [{
        id_titulo: record.id,
        id_cliente: record.id_cliente,
        id_contrato: titleContract(record),
        id_renegociacao: oldRef,
        id_renegociacao_novo: newRef,
        titulo_renegociado: first(fields.titulo_renegociado, null),
        tipo_renegociacao: first(fields.tipo_renegociacao, null),
        valor: first(fields.valor, null),
        valor_aberto: first(fields.valor_aberto, null),
        status: first(fields.status, null),
      }] : [];
    }),
    situacao_na_data_do_evento: customer.situacao_por_evento || [],
    limitacoes: customer.limitacoes || [],
  };
}

function exportFinancialQuery(query, idField) {
  return {
    status: query?.status || 'not_queried',
    linhas_retornadas: number(query?.queried_rows),
    registros_unicos: number(query?.unique_records),
    duplicados: number(query?.deduplicated_rows),
    registros: (query?.records || []).map((record) => exportFinancialRecord(record, idField)),
    limitacao: query?.limitation || null,
  };
}

function exportFinancialRecord(record, idField) {
  return {
    [idField]: record.id,
    id_cliente: record.id_cliente,
    campos_originais: record.source_fields || {},
    disponibilidade_dos_campos: record.field_availability || {},
  };
}

function exportFinancialOrderRef(order) {
  return {
    conexao_ixc_id: order.connection_id,
    id_os: order.id_os,
    referencia_os: order.evidence_ref,
    secao_da_os: order.section,
    id_assunto: order.id_assunto,
    assunto: order.assunto,
    data_abertura: order.data_abertura,
    id_contrato_kit: order.id_contrato_kit,
    id_login: order.id_login,
    id_receber: order.id_receber,
    motivos_do_gatilho: order.trigger_reasons,
    os_principais_relacionadas: order.related_primary_refs,
  };
}

function sourceOrder(order, catalogName) {
  const fields = order.source_fields && typeof order.source_fields === 'object' ? order.source_fields : {};
  const id = first(fields.id, order.id);
  const fieldValue = (name, fallback = null) => Object.prototype.hasOwnProperty.call(fields, name) ? fields[name] : fallback;
  const activity = order.activity_in_month || {};
  const dateMarkers = [...(activity.changed_fields || []), ...(activity.planned_fields || [])];
  if (activity.opened) dateMarkers.push('data_abertura');
  if (activity.closed) dateMarkers.push('data_fechamento');
  return {
    conexao_ixc_id: order.connection_id,
    id_os: id,
    id_cliente: fieldValue('id_cliente', order.id_cliente),
    id_contrato_kit: fieldValue('id_contrato_kit', order.id_contrato_kit),
    id_login: fieldValue('id_login', order.id_login),
    id_assunto: fieldValue('id_assunto', order.id_assunto),
    assunto: first(catalogName, order.assunto),
    setor: fieldValue('setor', order.setor),
    tipo_os: fieldValue('tipo', order.source_order_type),
    id_tecnico: fieldValue('id_tecnico', order.id_tecnico),
    id_atendente: fieldValue('id_atendente', order.id_atendente),
    descricao_abertura: fieldValue('mensagem', order.mensagem),
    resposta_tecnica: fieldValue('mensagem_resposta', order.mensagem_resposta),
    solucao: fieldValue('solucao', order.solucao),
    id_diagnostico: fieldValue('id_su_diagnostico', null),
    id_diagnostico_especifico: fieldValue('id_diagnostico_especifico', null),
    status_atual: fieldValue('status', order.status_atual),
    datas_originais: Object.fromEntries(Object.entries(fields).filter(([name]) => /^data_|^ultima_atualizacao$/.test(name))),
    atividade_no_periodo: {
      abertura: activity.opened === true,
      fechamento: activity.closed === true,
      outros_marcos_de_data: [...new Set(dateMarkers)],
    },
    duracao_abertura_ao_encerramento_calculada: order.service_duration ? {
      campo_inicio: order.service_duration.start_field,
      inicio_original: order.service_duration.start_raw,
      campo_fim: order.service_duration.end_field,
      fim_original: order.service_duration.end_raw,
      valida: order.service_duration.valid,
      precisao: order.service_duration.precision,
      total_minutos: order.service_duration.duration_minutes,
      dias: order.service_duration.days,
      horas_adicionais: order.service_duration.hours,
      minutos_adicionais: order.service_duration.minutes,
      excepcional_acima_de_30_dias: order.service_duration.exceptional,
      limitacao: order.service_duration.issue,
    } : null,
    disponibilidade_dos_campos: order.field_availability || null,
    campos_originais: fields,
  };
}

function sourceRelatedOrder(order) {
  const fields = order.source_fields && typeof order.source_fields === 'object' ? order.source_fields : {};
  const fieldValue = (name, fallback = null) => Object.prototype.hasOwnProperty.call(fields, name) ? fields[name] : fallback;
  return {
    conexao_ixc_id: order.connection_id,
    nome_conexao: order.connection_name,
    id_os: first(fields.id, order.id),
    id_cliente: fieldValue('id_cliente', order.id_cliente),
    id_contrato_kit: fieldValue('id_contrato_kit', order.id_contrato_kit),
    id_login: fieldValue('id_login', order.id_login),
    id_assunto: fieldValue('id_assunto', order.id_assunto),
    assunto: order.assunto,
    status_atual: fieldValue('status', order.status),
    data_abertura: fieldValue('data_abertura', order.data_abertura),
    data_fechamento: fieldValue('data_fechamento', order.data_fechamento),
    descricao_abertura: fieldValue('mensagem', order.mensagem),
    resposta_tecnica: fieldValue('mensagem_resposta', order.resposta),
    solucao: fieldValue('solucao', order.solucao),
    os_principais_relacionadas: order.primary_order_refs || [],
    ligacao_por_ids: order.link_assessment || 'not_enough_fields',
    disponibilidade_dos_campos: order.field_availability || null,
    campos_originais: fields,
  };
}

function validateMainOrders(orders, period) {
  const start = typeof period.start === 'string' ? period.start.slice(0, 10) : '';
  const endExclusive = typeof period.end_exclusive === 'string' ? period.end_exclusive.slice(0, 10) : '';
  const seen = new Set();
  for (const order of orders) {
    const key = orderKey(order);
    const status = String(order.status ?? order.source_fields?.status ?? '').trim().toUpperCase();
    const closed = dateOnly(order.data_fechamento ?? order.source_fields?.data_fechamento);
    if (!start || !endExclusive || status !== 'F' || !closed || closed < start || closed >= endExclusive) {
      throw new Error(`A O.S. ${order.id ?? '(sem ID)'} não passou a validação de status F e data_fechamento do período. A exportação foi interrompida para evitar um JSON inconsistente.`);
    }
    if (seen.has(key)) throw new Error(`A O.S. ${order.id ?? '(sem ID)'} apareceu mais de uma vez na seção principal. A exportação foi interrompida para evitar contagem duplicada.`);
    seen.add(key);
  }
}

function subjectName(catalogs, connectionId, subjectId) {
  for (const catalog of catalogs) {
    if (catalog.connection_id !== connectionId) continue;
    const subject = (catalog.subjects || []).find((item) => String(item.id) === String(subjectId));
    if (subject) return subject.name;
  }
  return null;
}

function orderKey(order) { return `${order.connection_id || ''}\u0000${order.id || ''}`; }
function dateOnly(value) {
  if (typeof value !== 'string') return null;
  const iso = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}
function first(...values) { return values.find((value) => value !== null && value !== undefined && value !== '') ?? null; }
function positiveIxcId(value) {
  const id = value === null || value === undefined ? '' : String(value).trim();
  return /^[1-9]\d*$/.test(id) ? id : null;
}
function number(value) { return Number.isFinite(Number(value)) ? Number(value) : 0; }
function localDate(value, timeZone) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}
function countBy(items, getKey) {
  return items.reduce((counts, item) => {
    const key = getKey(item) || '(vazio)';
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
}
function structureFieldNames(fields) {
  return Object.keys(fields || {}).filter((key) => /estrutura|pop|torre|enlace|equipamento|cto|olt|pon/i.test(key)
    && fields[key] !== null && fields[key] !== undefined && fields[key] !== '');
}
function hasStructureFields(fields) { return structureFieldNames(fields).length > 0; }
function collectDiagnosisIds(...groups) {
  const values = new Map();
  for (const order of groups.flat()) {
    for (const [field, label] of [['id_su_diagnostico', 'diagnostico'], ['id_diagnostico_especifico', 'diagnostico_especifico']]) {
      const id = order.campos_originais?.[field] ?? order[field === 'id_su_diagnostico' ? 'id_diagnostico' : 'id_diagnostico_especifico'];
      if (id !== null && id !== undefined && id !== '') values.set(`${label}:${id}`, { id, tipo: label, descricao: null });
    }
  }
  return [...values.values()];
}
