// Formatação compartilhada de nome e telefone para as telas de conversas.

// Formata apenas números plausíveis. Valores fora dessas formas não são
// disfarçados como telefone (inclui IDs internos e LIDs do WhatsApp).
export function formatPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    const areaCode = digits.slice(2, 4);
    const local = digits.slice(4);
    return local.length === 9
      ? `(${areaCode}) ${local.slice(0, 5)}-${local.slice(5)}`
      : `(${areaCode}) ${local.slice(0, 4)}-${local.slice(4)}`;
  }
  if (digits.length >= 10 && digits.length <= 13) return `+${digits}`;
  return null;
}

export function formatPhoneOrId(phone) {
  return formatPhone(phone) || '';
}

export function contactInitials(name, phone) {
  const parts = String(name || '').trim().split(/\s+/).map((part) =>
    Array.from(part).filter((char) => /[0-9A-Za-zÀ-ÖØ-öø-ÿ]/.test(char)).join(''),
  ).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.slice(-2) || '?';
}
