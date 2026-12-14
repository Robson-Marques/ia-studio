import api, { extractErrorMessage } from '../lib/api';

// Serviços do atendimento compartilhado por WhatsApp e ConnectChat.

export async function listTeams(includeInactive = false) {
  try {
    const { data } = await api.get('/comm/attendance/teams', { params: { include_inactive: includeInactive || undefined } });
    return Array.isArray(data) ? data : [];
  } catch (err) { throw new Error(extractErrorMessage(err, 'Erro ao carregar equipes')); }
}

export async function createTeam(body) {
  try { const { data } = await api.post('/comm/attendance/teams', body); return data; }
  catch (err) { throw new Error(extractErrorMessage(err, 'Erro ao criar equipe')); }
}

export async function updateTeam(id, body) {
  try { const { data } = await api.patch(`/comm/attendance/teams/${id}`, body); return data; }
  catch (err) { throw new Error(extractErrorMessage(err, 'Erro ao atualizar equipe')); }
}

export async function addTeamMember(teamId, body) {
  try { const { data } = await api.post(`/comm/attendance/teams/${teamId}/members`, body); return data; }
  catch (err) { throw new Error(extractErrorMessage(err, 'Erro ao adicionar membro')); }
}

export async function removeTeamMember(teamId, userId) {
  try { const { data } = await api.delete(`/comm/attendance/teams/${teamId}/members/${userId}`); return data; }
  catch (err) { throw new Error(extractErrorMessage(err, 'Erro ao remover membro')); }
}

export async function listQueues(includeInactive = false) {
  try {
    const { data } = await api.get('/comm/attendance/queues', { params: { include_inactive: includeInactive || undefined } });
    return Array.isArray(data) ? data : [];
  } catch (err) { throw new Error(extractErrorMessage(err, 'Erro ao carregar filas')); }
}

export async function createQueue(body) {
  try { const { data } = await api.post('/comm/attendance/queues', body); return data; }
  catch (err) { throw new Error(extractErrorMessage(err, 'Erro ao criar fila')); }
}

export async function updateQueue(id, body) {
  try { const { data } = await api.patch(`/comm/attendance/queues/${id}`, body); return data; }
  catch (err) { throw new Error(extractErrorMessage(err, 'Erro ao atualizar fila')); }
}

export async function listAttendanceUsers() {
  try {
    const { data } = await api.get('/comm/attendance/users');
    return Array.isArray(data) ? data : [];
  } catch (err) { throw new Error(extractErrorMessage(err, 'Erro ao carregar usuários')); }
}
