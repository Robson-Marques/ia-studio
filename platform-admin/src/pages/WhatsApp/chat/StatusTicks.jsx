import React from 'react';
import { DSIcon } from '@/components/ds';

// Tiques de status (sent / delivered / read / failed). Cores fixas de propósito
// (convenção do WhatsApp — o balão não é tematizado, ver comentário no
// ChatWindow.jsx).
export default function StatusTicks({ status }) {
  if (status === 'read') return <DSIcon name="check-double" size="sm" style={{ color: '#53bdeb' }} />;
  if (status === 'delivered') return <DSIcon name="check-double" size="sm" style={{ color: '#8696a0' }} />;
  if (status === 'sent') return <DSIcon name="check" size="sm" style={{ color: '#8696a0' }} />;
  if (status === 'failed') return <DSIcon name="alert-triangle" size="sm" style={{ color: '#dc2626' }} />;
  return <DSIcon name="clock" size="sm" style={{ color: '#8696a0' }} />;
}
