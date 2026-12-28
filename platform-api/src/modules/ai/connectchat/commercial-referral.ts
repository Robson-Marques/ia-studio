/** Orientação comercial da Newnet para interessados em contratar. */
export const COMMERCIAL_WHATSAPP = '5527998250025';
export const COMMERCIAL_URL = `https://wa.me/${COMMERCIAL_WHATSAPP}`;

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Só encaminha intenções explícitas de nova contratação, sem pedir endereço. */
export function commercialReferral(message: string, previousReply?: string): string | null {
  const text = normalize(message);
  if (/\b(?:nao|nunca)\s+(?:quero|queria|pretendo|desejo|sou|estou)\b/.test(text)
    && !/\b(?:mas|e sim|sou (?:uma )?pessoa nova)\b/.test(text)) return null;
  const explicit = /\b(?:quero|queria|gostaria de|desejo|pretendo|vou)\s+(?:ser (?:um |uma )?cliente|me tornar (?:um |uma )?cliente|contratar|assinar (?:a |uma )?(?:internet|plano)|conhecer (?:os |os novos )?planos)\b/.test(text)
    || /\b(?:novo cliente|nova cliente|pessoa nova querendo ser cliente|interessad[oa] em contratar)\b/.test(text);
  if (explicit) {
    return `Para consultar os planos e a disponibilidade, fale com o setor comercial da Newnet pelo WhatsApp (27) 99825-0025.\n[Chamar comercial](${COMMERCIAL_URL})`;
  }
  if (previousReply?.includes(COMMERCIAL_URL) && /\b(?:rua|avenida|bairro|cep|endereco|moro|resido)\b/.test(text)) {
    return `O comercial pode confirmar a disponibilidade nesse endereço. Chame pelo WhatsApp (27) 99825-0025 para enviar os dados diretamente.\n[Chamar comercial](${COMMERCIAL_URL})`;
  }
  return null;
}
