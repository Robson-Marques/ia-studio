import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  greetingForNewnet,
  habitualCustomerConfirmed,
  habitualCustomerQuestion,
  locatedCustomerQuestion,
  identityConfirmation,
} from './customer-dialogue';

test('confirma o cadastro localizado e reconhece a resposta do cliente', () => {
  assert.equal(locatedCustomerQuestion('Marcelle Silva', true, new Date('2026-11-22T18:00:00Z')),
    'Boa tarde!\n\nLocalizei o cadastro de Marcelle Silva. O atendimento é para esse titular?');
  assert.match(locatedCustomerQuestion(null, false), /^Localizei o cadastro\./);
  assert.equal(identityConfirmation('Sim!'), 'YES');
  assert.equal(identityConfirmation('Não'), 'NO');
  assert.equal(identityConfirmation('Minha internet está lenta'), null);
});

test('cumprimenta no horário local da Newnet', () => {
  assert.equal(greetingForNewnet(new Date('2026-11-22T12:00:00Z')), 'Bom dia');
  assert.equal(greetingForNewnet(new Date('2026-11-22T18:00:00Z')), 'Boa tarde');
  assert.equal(greetingForNewnet(new Date('2026-11-22T22:30:00Z')), 'Boa noite');
});

test('saúda e se apresenta antes de confirmar o cliente habitual', () => {
  assert.equal(
    habitualCustomerQuestion('Edimarcia Medeiros da Rocha', 'Oi', new Date('2026-11-22T22:30:00Z')),
    'Boa noite! Eu sou a Nete, da Newnet.\n\nO atendimento é sobre a conexão de Edimarcia Medeiros da Rocha?',
  );
});

test('acolhe o problema já informado antes da confirmação', () => {
  assert.match(
    habitualCustomerQuestion('Edimarcia Medeiros da Rocha', 'Estou sem conexão'),
    /^Entendi\. Vou cuidar disso com você\./,
  );
});

test('confirma de forma acolhedora e não reclassifica o sim como nova intenção', () => {
  assert.equal(
    habitualCustomerConfirmed('Edimarcia Medeiros da Rocha'),
    'Perfeito, Edimarcia. Obrigada por confirmar.\n\nComo posso ajudar você hoje?',
  );
});

test('separa a composição da abertura em parágrafos legíveis', () => {
  assert.match(habitualCustomerQuestion('Edimarcia', 'Oi'), /Newnet\.\n\nO atendimento é sobre a conexão/);
  assert.match(habitualCustomerConfirmed('Edimarcia'), /confirmar\.\n\nComo posso/);
});
