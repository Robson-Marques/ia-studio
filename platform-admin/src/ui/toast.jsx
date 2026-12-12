// ─────────────────────────────────────────────────────────────────
// IMPLEMENTAÇÃO SHADCN (sonner) SOB ALIAS LEGADO (@ui).
// DÉBITO: mover pra src/components/ui/ e trocar alias; refatorar os ~61
// arquivos consumidores de useToast() pra importar diretamente `toast` do
// sonner.
// -----------------------------------------------------------------
// API legada preservada: const toast = useToast(); toast.error|success|warn|info(msg).
// Por baixo, cada chamada dispara sonner.toast — mesma UX, sem Context manual,
// animação Radix, viewport único montado no nível do app.
// ─────────────────────────────────────────────────────────────────
import React from 'react';
import { Toaster } from '@/components/ui/sonner';
import { toast as sonner } from 'sonner';

// API compatível com o Studio UI original.
const api = {
  error:   (m, o) => sonner.error(m, o),
  success: (m, o) => sonner.success(m, o),
  warn:    (m, o) => sonner.warning(m, o),
  warning: (m, o) => sonner.warning(m, o),
  info:    (m, o) => sonner.info ? sonner.info(m, o) : sonner(m, o),
  show:    (m, o) => sonner(m, o),
  dismiss: (id) => sonner.dismiss(id),
};

export function ToastProvider({ children }) {
  // Monta o <Toaster> (viewport único do sonner) ao lado dos filhos.
  return (
    <>
      {children}
      <Toaster position="top-right" richColors closeButton />
    </>
  );
}

export function useToast() {
  // useToast() continua sendo chamado dentro de componentes; o sonner não
  // depende de Context, então a API é apenas uma referência estável à api.
  return api;
}
