// Tema do kit local (substitui as funções de tema do Studio UX).
// API compatível: configureTheme, applyTheme, setTheme, isDark — além de
// setAccent/getMode usados pelo painel de Personalizar.
//
// Modo é 'light' | 'dark' | 'system' (guardado em localStorage, namespaçado
// por configureTheme para não colidir com outros sistemas). O accent é gravado
// inline em --su-action (sobrepõe o default azul do tema); o resto dos tokens
// vem do CSS (ui.css + liquid-glass.css).

let NS = 'app';
const themeKey = () => `${NS}_su_theme`;
const accentKey = () => `${NS}_su_accent`;

function sysDark() {
  return typeof window !== 'undefined'
    && window.matchMedia
    && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function configureTheme(opts = {}) {
  if (opts.namespace) NS = opts.namespace;
}

export function getMode() {
  try { return localStorage.getItem(themeKey()) || 'system'; }
  catch { return 'system'; }
}

export function isDark() {
  const m = getMode();
  return m === 'dark' || (m === 'system' && sysDark());
}

function syncRoot(dark) {
  const el = document.documentElement;
  el.classList.toggle('dark', dark);
  el.setAttribute('data-theme', dark ? 'dark' : 'light');
}

export function applyTheme() {
  const dark = isDark();
  syncRoot(dark);
  try {
    const a = localStorage.getItem(accentKey());
    if (a) document.documentElement.style.setProperty('--su-action', a);
  } catch { /* storage indisponível */ }
}

export function setTheme(mode) {
  try { localStorage.setItem(themeKey(), mode); } catch { /* noop */ }
  applyTheme();
  return isDark();
}

export function getAccent() {
  try { return localStorage.getItem(accentKey()) || ''; } catch { return ''; }
}

export function setAccent(hex) {
  try { localStorage.setItem(accentKey(), hex); } catch { /* noop */ }
  if (hex) document.documentElement.style.setProperty('--su-action', hex);
}

// Reaplica quando o SO muda de tema e o modo é 'system'.
if (typeof window !== 'undefined' && window.matchMedia) {
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (getMode() === 'system') applyTheme();
    });
  } catch { /* Safari antigo */ }
}
