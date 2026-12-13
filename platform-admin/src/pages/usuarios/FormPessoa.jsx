import React, { useEffect, useState } from 'react';
import { Button, Field, Input, Modal, PhoneInput, Select, useToast } from '@/components/ds';
import { createUser, updateUser } from '../../services/users';

// Modal de cadastro/edição de pessoa. API preservada da versão inline da
// Usuarios.jsx original (v0.13.30 → v0.13.31): mesmas props, mesma UI, mesmos
// validadores no `salvar`.
export default function FormPessoa({ open, editing, profiles, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', profile_id: '', password: '', whatsapp_phone: '' });
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(editing
      ? {
        name: editing.name || '',
        email: editing.email || '',
        profile_id: editing.profile_id || editing.profile?.id || '',
        password: '',
        whatsapp_phone: editing.whatsapp_phone || '',
      }
      : { name: '', email: '', profile_id: '', password: '', whatsapp_phone: '' });
  }, [open, editing]);

  const set = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  async function salvar() {
    if (!form.name.trim()) { toast.error('Informe o nome.'); return; }
    if (!editing && !form.email.trim()) { toast.error('Informe o e-mail.'); return; }
    if (!form.profile_id) { toast.error('Escolha o perfil de acesso.'); return; }
    if (!editing && (!form.password || form.password.length < 8)) {
      toast.error('A senha inicial precisa de pelo menos 8 caracteres.');
      return;
    }
    setSalvando(true);
    try {
      if (editing) {
        await updateUser(editing.id, {
          name: form.name.trim(),
          profile_id: form.profile_id,
          whatsapp_phone: form.whatsapp_phone || null,
        });
        toast.success('Dados salvos.');
      } else {
        await createUser({
          name: form.name.trim(),
          email: form.email.trim(),
          profile_id: form.profile_id,
          password: form.password,
          ...(form.whatsapp_phone ? { whatsapp_phone: form.whatsapp_phone } : {}),
        });
        toast.success('Pessoa cadastrada. Passe a senha inicial para ela.');
      }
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
      title={editing ? 'Editar pessoa' : 'Nova pessoa'}
      footer={
        <>
          <Button variant="secondary" disabled={salvando} onClick={onClose}>Cancelar</Button>
          <Button variant="primary" loading={salvando} onClick={salvar}>Salvar</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nome" required>
          <Input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Nome completo" autoFocus />
        </Field>
        <Field
          label="E-mail"
          required
          hint={editing ? 'Não muda depois do cadastro — é com ele que a pessoa entra.' : 'É com ele que a pessoa entra no sistema.'}
        >
          <Input
            type="email"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            placeholder="pessoa@empresa.com"
            disabled={Boolean(editing)}
          />
        </Field>
        <Field label="Perfil de acesso" required hint="Define o que ela pode fazer aqui dentro.">
          <Select value={form.profile_id} onChange={(e) => set('profile_id', e.target.value)}>
            <option value="">Selecione…</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="WhatsApp para avisos" hint="Só para alerta interno (ex.: incidente de rede). Deixe vazio se ela não recebe.">
          <PhoneInput value={form.whatsapp_phone} onChange={(v) => set('whatsapp_phone', v)} />
        </Field>
        {!editing && (
          <Field label="Senha inicial" required hint="Pelo menos 8 caracteres. Ela pode trocar depois, em Minha conta.">
            <Input
              type="password"
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
              autoComplete="new-password"
            />
          </Field>
        )}
      </div>
    </Modal>
  );
}
