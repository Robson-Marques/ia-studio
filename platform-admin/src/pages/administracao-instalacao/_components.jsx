import React from 'react';
import { Badge, Banner, Card } from '@/components/ds';
import { formatDateTime } from '../../lib/format';
import { isSnapshotOperation, statusTone } from './_helpers';

// Peças de apresentação pequenas, compartilhadas entre Atualizacao e Backups.
// Uma pergunta por arquivo: aqui só blocos "mostrar X" (métrica, log, histórico).

export function Metric({ label, value, detail }) {
  return (
    <Card>
      <div className="p-5">
        <p className="text-sm m-0" style={{ color: 'hsl(var(--muted-foreground))' }}>{label}</p>
        <p className="text-xl font-bold mt-1 mb-0">{value}</p>
        {detail && <p className="text-xs m-0" style={{ color: 'hsl(var(--muted-foreground))' }}>{detail}</p>}
      </div>
    </Card>
  );
}

export function Log({ lines, empty }) {
  return (
    <pre style={{
      margin: 0, padding: 12, maxHeight: 320, overflow: 'auto', borderRadius: 8,
      border: '1px solid hsl(var(--border))', background: 'hsl(var(--muted))',
      color: 'hsl(var(--muted-foreground))',
      fontFamily: 'monospace', fontSize: 12,
      whiteSpace: 'pre-wrap', wordBreak: 'break-word',
    }}>
      {lines?.length ? lines.join('\n') : empty}
    </pre>
  );
}

export function UpgradeLog({ current }) {
  return (
    <Card>
      <div className="p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold m-0">Atualização {current.to_version ? `para ${current.to_version}` : ''}</p>
          <Badge tone={statusTone(current.status)}>{current.status || 'desconhecido'}</Badge>
        </div>
        {current.error_step && <Banner tone="danger">Falha na etapa: {current.error_step}</Banner>}
        <Log lines={current.log_lines} empty={current.status === 'RUNNING' ? 'Aguardando saída do script…' : 'Nenhum log registrado.'} />
      </div>
    </Card>
  );
}

export function OperationLog({ operation, reconnecting }) {
  const noun = operation.kind === 'RESTORE' ? 'Restauração' : 'Backup';
  const inherited = isSnapshotOperation(operation);
  const title = inherited ? 'Registro anterior encerrado'
    : operation.status === 'RUNNING' ? `${noun} em andamento`
    : operation.status === 'SUCCESS' ? `${noun} concluído`
    : `${noun} falhou`;
  return (
    <Card>
      <div className="p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold m-0">{title}</p>
          <Badge tone={inherited ? 'warning' : statusTone(operation.status)}>{inherited ? 'ENCERRADO' : operation.status}</Badge>
        </div>
        {reconnecting && (
          <Banner tone="info">
            A restauração está em andamento. Aguarde a reconexão automática; não atualize a página nem repita a operação.
          </Banner>
        )}
        {inherited ? (
          <Banner tone="warning">
            Este registro foi capturado dentro do pacote antes de o backup anterior terminar. Ele foi encerrado para não bloquear esta instalação.
          </Banner>
        ) : operation.error && <Banner tone="danger">{operation.error}</Banner>}
        <Log lines={operation.log_lines} empty={operation.status === 'RUNNING' ? 'Aguardando saída da operação…' : 'Nenhum detalhe adicional foi registrado.'} />
      </div>
    </Card>
  );
}

export function History({ entries }) {
  return (
    <div className="space-y-2">
      {entries.map((entry) => (
        <div
          key={entry.id || `${entry.started_at}-${entry.to_version}`}
          className="flex flex-wrap items-center justify-between gap-3 rounded p-3"
          style={{ border: '1px solid hsl(var(--border))' }}
        >
          <div>
            <code style={{ fontFamily: 'monospace' }}>{entry.from_version || '—'} → {entry.to_version || '—'}</code>
            <p className="text-xs m-0" style={{ color: 'hsl(var(--muted-foreground))' }}>
              {formatDateTime(entry.started_at || entry.created_at)}
            </p>
          </div>
          <Badge tone={statusTone(entry.status)}>{entry.status || 'desconhecido'}</Badge>
        </div>
      ))}
    </div>
  );
}
