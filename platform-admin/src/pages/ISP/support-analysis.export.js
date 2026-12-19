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
  const recordedLookbackDays = Number(history.lookback_days ?? period.lookback_days);
  const lookbackDays = [30, 60, 90].includes(recordedLookbackDays) ? recordedLookbackDays : 60;
  const collectionAt = evidence?.filters?.extraction_cutoff_at || evidence.generated_at || analysis?.completed_at || null;
  const originalSchema = evidence.schema_version || null;
  const legacyEvidence = originalSchema !== '3.0';
  const periodStart = period.start || null;
  const periodEndExclusive = period.end_exclusive || null;
  const isOpen = (order) => STATUS_OPEN.has(String(order.status_atual ?? order.source_fields?.status ?? '').trim().toUpperCase());
  const inPeriod = (order) => Boolean(order.activity_in_month?.opened
    || order.activity_in_month?.closed || order.activity_in_month?.changed || order.activity_in_month?.planned
    || order.activity_in_month?.changed_fields?.length || order.activity_in_month?.planned_fields?.length);

  const mainOrders = allOrders.filter((order) => inPeriod(order) || isOpen(order));
  const mainKeys = new Set(mainOrders.map(orderKey));
  const historyByKey = new Map();
  const relations = [];

  for (const link of historyLinks) {
    const linkedOrders = Array.isArray(link.historical_orders) ? link.historical_orders : [];
    if (!linkedOrders.length) {
      relations.push({
        conexao_ixc_id: link.connection_id,
        os_principal_id: link.primary_order_id,
        os_principal_id_cliente: link.primary_id_cliente ?? link.id_cliente,
        os_principal_data_abertura: link.primary_data_abertura ?? null,
        historico_janela_inicio: link.window_start,
        historico_data_limite_local_inclusiva: link.extraction_date_through || link.window_end || null,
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
        historico_data_limite_local_inclusiva: link.extraction_date_through || link.window_end || null,
        coleta_cortada_em: link.extraction_cutoff_at || collectionAt,
        os_historica_id: order.id,
        os_historica_conexao_ixc_id: order.connection_id,
        os_historica_id_cliente: order.id_cliente,
        relacao_por_data: order.relation_to_primary,
        dias_entre_aberturas: order.days_from_primary_opening,
        collection_status: link.collection_status,
        limitacao: link.limitation,
        registro_original_em: mainKeys.has(key) ? 'ordens_principais' : 'historico_clientes.registros_unicos',
      });
    }
  }

  const historicalOrders = [...historyByKey.entries()]
    .filter(([key]) => !mainKeys.has(key))
    .map(([, order]) => sourceOrder(order, null));
  const mainPayload = mainOrders.map((order) => sourceOrder(order, subjectName(catalogs, order.connection_id, order.id_assunto)));
  const historyOrderKeys = new Set([...historyByKey.keys()]);
  const historyOnlyCount = [...historyOrderKeys].filter((key) => !mainKeys.has(key)).length;
  const queryRows = number(evidence.coverage?.queried_rows);
  const historyQueryRows = number(history.queried_rows);
  const structureQueryRows = number(evidence.structure_collection?.queried_rows);
  const allUniqueKeys = new Set([...allOrders.map(orderKey), ...historyOrderKeys]);
  const uniqueCollectedCount = new Set(allOrders.map(orderKey)).size;
  const statusCounts = countBy(mainOrders, (order) => String(order.status_atual ?? order.source_fields?.status ?? '(vazio)'));
  const openInPeriod = mainOrders.filter((order) => inPeriod(order) && isOpen(order)).length;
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
      conexao_ixc_id: order.conexao_ixc_id, id_os: order.id_os, registro_original_em: 'ordens_principais',
    });
  }
  for (const entry of structureEvidence) {
    const fields = entry?.source_fields && typeof entry.source_fields === 'object' ? entry.source_fields : {};
    const id = first(fields.id, null);
    if (id === null) continue;
    const key = `${entry.connection_id || ''}\u0000${id}`;
    if (mainKeys.has(key)) {
      structureMainRefs.set(key, { conexao_ixc_id: entry.connection_id, id_os: id, registro_original_em: 'ordens_principais' });
    } else if (historyByKey.has(key)) {
      structureHistoryRefs.set(key, { conexao_ixc_id: entry.connection_id, id_os: id, registro_original_em: 'historico_clientes.registros_unicos' });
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
    schema: 'newnet-ixc-support-collection/3.0',
    metadados_da_coleta: {
      schema_original_da_execucao: originalSchema,
      coletado_em: collectionAt,
      fuso_horario: evidence.timezone || 'America/Sao_Paulo',
      ano: analysis?.year ?? period.year ?? 2026,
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
        atividade_periodo: 'campos de data consultados separadamente; abertura, fechamento, atualização, execução, agenda e demais marcos disponíveis',
        status_atual_aberto: 'consulta adicional de registros com status atual A',
        historico_clientes: `todos os assuntos, por id_cliente, de ${lookbackDays} dias antes da abertura da O.S. principal até a data da coleta`,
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
      quantidade_os_status_A_com_atividade_no_periodo: openInPeriod,
      quantidade_os_com_abertura_no_periodo: openedInPeriod,
      quantidade_os_com_data_de_fechamento_no_periodo: closedInPeriod,
      quantidade_os_com_outros_marcos_no_periodo: otherMovements,
      quantidade_os_abertas_no_instante_da_coleta: allOrders.filter(isOpen).length,
      quantidade_os_historicas_unicas_fora_da_secao_principal: historyOnlyCount,
      quantidade_vinculos_historicos: relations.filter((relation) => relation.os_historica_id !== null).length,
      quantidade_consultas_de_historico_por_os_principal: historyLinks.length,
      quantidade_os_historicas_que_tambem_sao_principais: [...historyOrderKeys].filter((key) => mainKeys.has(key)).length,
      quantidade_os_estruturais_referenciadas: structureMainRefs.size + structureHistoryRefs.size + structureRecords.length,
      linhas_retornadas_por_fonte: {
        coleta_principal_su_oss_chamado: queryRows,
        historico_clientes_su_oss_chamado: historyQueryRows,
        complemento_estrutura_su_oss_chamado: structureQueryRows,
        soma_sem_deduplicar_consultas: queryRows + historyQueryRows + structureQueryRows,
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
        data_limite_local_inclusiva: localDate(collectionAt, evidence.timezone || 'America/Sao_Paulo'),
      },
      estrutura: {
        disponivel: evidence.structure_collection?.available === true,
        os_unicas: structureMainRefs.size + structureHistoryRefs.size + structureRecords.length,
        consulta_complementar: structureQueryRows,
        linhas_deduplicadas: number(evidence.structure_collection?.deduplicated_rows),
        erros_de_origem: number(evidence.structure_collection?.source_errors),
      },
      cobertura_completa: !legacyEvidence && evidence.coverage?.complete === true && history.complete === true,
      limitacoes_registradas: number(evidence.coverage?.errors),
    },
    ordens_principais: mainPayload,
    historico_clientes: {
      criterio: `OS de todos os assuntos do mesmo id_cliente, entre ${lookbackDays} dias antes da abertura da OS principal e o fim da data local da coleta.`,
      registros_unicos: historicalOrders,
      registros_que_tambem_constam_em_ordens_principais: [...historyByKey.entries()]
        .filter(([key]) => mainKeys.has(key))
        .map(([, order]) => ({ conexao_ixc_id: order.connection_id, id_os: order.id, id_cliente: order.id_cliente })),
    },
    vinculos_entre_os: relations,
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
      registros_ja_incluidos_em_historico_clientes: [...structureHistoryRefs.values()],
      outros_registros_principais_com_campos_de_estrutura: mainPayload
        .filter((order) => order.id_cliente !== '2' && hasStructureFields(order.campos_originais))
        .map((order) => ({ conexao_ixc_id: order.conexao_ixc_id, id_os: order.id_os, campos_de_estrutura_presentes: structureFieldNames(order.campos_originais) })),
    },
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
      ...(number(evidence.coverage?.subject_catalog_errors) > 0 ? ['Um ou mais catálogos completos de assuntos não puderam ser consultados; confira catalogos_disponiveis.conexoes.'] : []),
      'A linha de su_oss_chamado contém mensagem e resposta atuais da O.S.; não representa necessariamente toda a aba de interações/comentários.',
      'A origem consultada não fornece as transições de status (estado anterior, estado novo e operador); datas da própria linha não reconstroem esse log.',
      'O catálogo de diagnósticos não foi consultado. Os IDs de diagnóstico existentes são preservados nos campos originais das O.S.',
      'A última atualização não é tratada como data de abertura nem como evento de status.',
      'Campos não retornados, vazios ou preenchidos são distinguidos em disponibilidade_dos_campos de cada registro.',
    ],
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

function subjectName(catalogs, connectionId, subjectId) {
  for (const catalog of catalogs) {
    if (catalog.connection_id !== connectionId) continue;
    const subject = (catalog.subjects || []).find((item) => String(item.id) === String(subjectId));
    if (subject) return subject.name;
  }
  return null;
}

function orderKey(order) { return `${order.connection_id || ''}\u0000${order.id || ''}`; }
function first(...values) { return values.find((value) => value !== null && value !== undefined && value !== '') ?? null; }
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
