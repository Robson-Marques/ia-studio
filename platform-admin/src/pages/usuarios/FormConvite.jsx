import React, { useEffect, useState } from 'react';
import { Button, CopyButton, Field, Input, Modal, Select, useToast } from '@/components/ds';
import { createInvite } from '../../services/invites';

// Modal de criação de convite. Sistema não dispara e-mail sozinho — depois de
// criar, mostra o link pra copiar e enviar à pessoa.
export default function FormConvite({ open, profiles, onClose, onSaved }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [profileId, setProfileId] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [link, setLink] = useState('');

  useEffect(() => {
    if (open) { setEmail(''); setProfileId(''); setLink(''); }
  }, [open]);

  async function salvar() {
    if (!email.trim()) { toast.error('Informe o e-mail.'); return; }
    if (!profileId) { toast.error('Escolha o perfil de acesso.'); return; }
    setSalvando(true);
    try {
      const inv = await createInvite({ email: email.trim(), profile_id: profileId });
      const token = inv?.token || inv?.invite_token || inv?.id;
      setLink(`${window.location.origin}/convite/${token}`);
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={salvando ? undefined : onClose}
      title="Novo convite"
      footer={
        link ? (
          <Button variant="primary" onClick={onClose}>Pronto</Button>
        ) : (
          <>
            <Button variant="secondary" disabled={salvando} onClick={onClose}>Cancelar</Button>
            <Button variant="primary" loading={salvando} onClick={salvar}>Criar convite</Button>
          </>
        )
      }
    >
      {link ? (
        <div className="space-y-3">
          <p style={{ fontSize: 13, margin: 0, color: 'hsl(var(--muted-foreground))' }}>
            Convite criado. <strong>Envie este link para a pessoa</strong> — o sistema não manda e-mail sozinho, e sem o
            link ela não tem como entrar.
          </p>
          <div className="flex items-center gap-2">
            <Input value={link} readOnly onFocus={(e) => e.target.select()} style={{ flex: 1, fontSize: 12 }} />
            <CopyButton
              value={link}
              label="Copiar"
              variant="secondary"
              size="md"
              onCopied={(ok) => { if (!ok) toast.error('Não deu para copiar — selecione e copie à mão antes de fechar.'); }}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label="E-mail" required hint="É com este e-mail que a pessoa vai entrar.">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="pessoa@empresa.com" autoFocus />
          </Field>
          <Field label="Vai entrar como" required hint="O perfil define o que ela pode fazer.">
            <Select value={profileId} onChange={(e) => setProfileId(e.target.value)}>
              <option value="">Selecione…</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        </div>
      )}
    </Modal>
  );
}
