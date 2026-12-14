import React, { useEffect, useState } from 'react';
import { getConnectchatAttachment } from '../../services/connectchat';
import AudioPlayer from '../Conversas/components/AudioPlayer';
import { attachmentLabel } from './conversation.helpers';

export default function MessageAttachment({ attachment }) {
  const [asset, setAsset] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    let url = '';
    getConnectchatAttachment(attachment.id)
      .then((content) => {
        url = content.url;
        if (alive) setAsset(content);
        else URL.revokeObjectURL(content.url);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [attachment.id]);

  if (error)
    return (
      <p style={{ margin: '8px 0 0', fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>
        Não foi possível abrir {attachmentLabel(attachment).toLowerCase()}.
      </p>
    );
  if (!asset)
    return (
      <p style={{ margin: '8px 0 0', fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>
        Carregando {attachmentLabel(attachment).toLowerCase()}…
      </p>
    );
  if (attachment.kind === 'IMAGE')
    return (
      <img
        src={asset.url}
        alt={attachment.originalName}
        style={{ display: 'block', maxWidth: '100%', maxHeight: 320, marginTop: '8px', borderRadius: '6px' }}
      />
    );
  if (attachment.kind === 'VIDEO')
    return (
      <video
        src={asset.url}
        controls
        playsInline
        preload="metadata"
        style={{
          display: 'block',
          width: '100%',
          maxHeight: 360,
          marginTop: '8px',
          borderRadius: '6px',
          background: 'hsl(var(--popover))',
        }}
      />
    );
  if (attachment.kind === 'AUDIO')
    return (
      <div style={{ marginTop: '8px' }}>
        <AudioPlayer src={asset.url} />
      </div>
    );
  return (
    <a
      href={asset.url}
      download={attachment.originalName}
      style={{ display: 'block', marginTop: '8px', color: 'inherit', fontSize: 13, fontWeight: 700 }}
    >
      📎 {attachment.originalName}
    </a>
  );
}
