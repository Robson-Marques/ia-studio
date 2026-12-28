const GREETING_ONLY = /^(oi+|ol[aá]|bom dia|boa tarde|boa noite|opa|hello)[!., ]*$/i;

export function greetingForNewnet(at: Date = new Date()): string {
  const hourText = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    hour12: false,
    timeZone: 'America/Sao_Paulo',
  }).format(at);
  const hour = Number.parseInt(hourText, 10) % 24;
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function habitualCustomerQuestion(
  customerName: string,
  incoming: string,
  at: Date = new Date(),
): string {
  if (GREETING_ONLY.test(incoming.trim())) {
    return `${greetingForNewnet(at)}! Eu sou a Nete, da Newnet.\n\n`
      + `O atendimento é sobre a conexão de ${customerName}?`;
  }
  return `Entendi. Vou cuidar disso com você.\n\n`
    + `Antes de continuar, preciso confirmar: o atendimento é sobre a conexão de ${customerName}?`;
}

export function habitualCustomerConfirmed(customerName: string | null): string {
  const firstName = customerName?.trim().split(/\s+/)[0];
  return firstName
    ? `Perfeito, ${firstName}. Obrigada por confirmar.\n\nComo posso ajudar você hoje?`
    : 'Perfeito, obrigada por confirmar.\n\nComo posso ajudar você hoje?';
}

export function locatedCustomerQuestion(name: string | null, greet: boolean, at = new Date()): string {
  const label = name?.trim().replace(/[\r\n]+/g, ' ').slice(0, 160);
  return (greet ? `${greetingForNewnet(at)}!\n\n` : '')
    + (label ? `Localizei o cadastro de ${label}. O atendimento é para esse titular?`
      : 'Localizei o cadastro. O atendimento é para esse titular?');
}

export function identityConfirmation(text: string): 'YES' | 'NO' | null {
  const normalized = text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.!?,]+$/g, '');
  if (/^(sim|sou eu|isso|correto|confirmo|e para ele|e para ela|para mim)(?:$|[,!])/ .test(normalized)) return 'YES';
  if (/^(nao|nao sou eu|outro titular|outro cliente|incorreto)$/.test(normalized)) return 'NO';
  return null;
}
