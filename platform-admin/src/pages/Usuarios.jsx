import React, { useEffect, useState } from 'react';
import { listProfiles } from '../services/profiles';
import AbaPessoas from './usuarios/AbaPessoas';
import AbaConvites from './usuarios/AbaConvites';

// Usuários e convites — quem entra na organização. Migrada pro DS na v0.10.16;
// desmembrada por aba na v0.13.31 (uma pergunta por arquivo: AbaPessoas +
// FormPessoa + AbaConvites + FormConvite + constants).
//
// Decisões de composição:
//
//  · **Duas abas, uma tela**: pessoa que já entrou e convite que ainda não foi
//    aceito são o mesmo assunto ("quem tem acesso") em dois estados. As abas usam
//    `id` (sem ele o `Tabs` do DS não marca a ativa — ver DS v1.2.33).
//  · **Formulário de usuário e de convite ficam em Modal**: campos curtos, nada a
//    redigir. Decisão confirmada pelo Robson — o convite são três campos, e a
//    pessoa só existe de verdade quando aceita.
//  · **Ativar/inativar e revogar vão para a barra de lote**, e só aparecem quando
//    TODA a seleção aceita a transição: oferecer "reativar" para quem já está
//    ativo é prometer o que não faz nada.
//  · **O link do convite usa `CopyButton`** em vez de clipboard à mão — e ele fica
//    na linha, porque é o único jeito de a pessoa receber o convite (não há envio
//    automático de e-mail aqui).

const ABAS = [
  { id: 'usuarios', label: 'Pessoas', icon: 'users' },
  { id: 'convites', label: 'Convites', icon: 'mail' },
];

export default function Usuarios() {
  const [aba, setAba] = useState('usuarios');
  const [profiles, setProfiles] = useState([]);

  useEffect(() => {
    let vivo = true;
    listProfiles()
      .then(({ items }) => { if (vivo) setProfiles(items); })
      .catch(() => { /* o seletor fica vazio; o erro aparece ao salvar */ });
    return () => { vivo = false; };
  }, []);

  const seg = { segments: ABAS, segment: aba, onSegment: setAba };
  return aba === 'usuarios'
    ? <AbaPessoas profiles={profiles} seg={seg} />
    : <AbaConvites profiles={profiles} seg={seg} />;
}
