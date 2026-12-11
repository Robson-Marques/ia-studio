#!/usr/bin/env node
/**
 * contrast-check.mjs — Verifica contraste WCAG dos tokens de texto do painel
 *
 * Lê platform-admin/src/index.css, extrai os tokens de texto (--ap-text-1..5)
 * e as superfícies principais no dark e no light, calcula o contraste de cada
 * combinação e falha com exit != 0 se algum texto comum ficar abaixo de 4.5:1
 * ou se algum "grande/gráfico" ficar abaixo de 3:1.
 *
 * Uso: node scripts/contrast-check.mjs
 *
 * O tema que o Robson configura é o dark; o light é checado como regressão
 * secundária.
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CSS_PATH = resolve(__dirname, '..', 'platform-admin', 'src', 'index.css');

// --- Paleta Tailwind usada nos badges dark (para checar contraste de badge)
const TW = {
  'emerald-300': '#6ee7b7', 'emerald-900': '#064e3b',
  'amber-300':   '#fcd34d', 'amber-900':   '#78350f',
  'red-300':     '#fca5a5', 'red-900':     '#7f1d1d',
  'blue-300':    '#93c5fd', 'blue-900':    '#1e3a8a',
  'violet-300':  '#c4b5fd', 'violet-900':  '#4c1d95',
  'orange-300':  '#fdba74', 'orange-900':  '#7c2d12',
  'slate-200':   '#e2e8f0', 'slate-700':   '#334155',
};

function parseTokens(css) {
  const blocks = {
    light: /:root\s*\{([^}]+)\}/m,
    dark:  /html\.dark\s*\{([^}]+)\}/m,
  };
  const out = { light: {}, dark: {} };
  for (const [name, re] of Object.entries(blocks)) {
    const match = css.match(re);
    if (!match) continue;
    for (const line of match[1].split('\n')) {
      const m = line.match(/--([a-z0-9-]+)\s*:\s*([^;]+);/i);
      if (!m) continue;
      const key = m[1].trim();
      const val = m[2].trim();
      // só valores hex sólidos; placeholders e rgba ficam de fora
      if (/^#[0-9a-f]{3,8}$/i.test(val)) out[name][key] = val;
    }
  }
  return out;
}

function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relLuminance([r, g, b]) {
  const lin = v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrast(fg, bg) {
  const L1 = relLuminance(hexToRgb(fg));
  const L2 = relLuminance(hexToRgb(bg));
  const [hi, lo] = L1 > L2 ? [L1, L2] : [L2, L1];
  return (hi + 0.05) / (lo + 0.05);
}

// --- Regras: cada token tem um nível esperado de legibilidade
// 'body'     => deve passar AA 4.5:1
// 'large'    => deve passar AA 3:1 (textos grandes / gráficos)
// 'disabled' => intencionalmente abaixo (não verificado contra AA de texto)
const TOKEN_LEVEL = {
  'ap-text-1':        'body',
  'ap-text-2':        'body',
  'ap-text-3':        'body',
  'ap-text-4':        'body',     // placeholder, badge, sidebar-item, table-th — todos texto legível
  'ap-text-5':        'body',     // sidebar-sub (link do menu) — tem que ser legível
  'ap-text-disabled': 'disabled',
};

const SURFACES = ['ap-bg', 'ap-bg-page', 'ap-surface', 'ap-surface-2', 'ap-surface-3', 'ap-sidebar', 'ap-header', 'ap-input-bg'];

function runOnTheme(themeName, tokens) {
  console.log(`\n=== ${themeName.toUpperCase()} ===`);
  const failures = [];
  for (const [tok, level] of Object.entries(TOKEN_LEVEL)) {
    if (!tokens[tok]) continue;
    const fg = tokens[tok];
    for (const surf of SURFACES) {
      if (!tokens[surf]) continue;
      const bg = tokens[surf];
      const ratio = contrast(fg, bg);
      const need = level === 'body' ? 4.5 : level === 'large' ? 3.0 : 0;
      const ok = level === 'disabled' ? true : ratio >= need;
      const mark = ok ? 'ok' : 'FAIL';
      const line = `  [${mark}] ${tok.padEnd(16)} on ${surf.padEnd(14)} = ${ratio.toFixed(2)}:1 (precisa ${need || '-'})`;
      console.log(line);
      if (!ok) failures.push({ tok, surf, ratio, need, theme: themeName });
    }
  }
  return failures;
}

function runBadgesDark(tokens) {
  console.log(`\n=== BADGES DARK (texto xs) ===`);
  const pairs = [
    ['green',  'emerald-300', 'emerald-900'],
    ['yellow', 'amber-300',   'amber-900'],
    ['red',    'red-300',     'red-900'],
    ['blue',   'blue-300',    'blue-900'],
    ['purple', 'violet-300',  'violet-900'],
    ['orange', 'orange-300',  'orange-900'],
    ['gray',   'slate-200',   'slate-700'],
  ];
  const failures = [];
  for (const [name, fgKey, bgKey] of pairs) {
    const fg = TW[fgKey];
    // badge dark usa bg-*-900/60 sobre surface (approximação: mistura 0.6 do bg-900 + 0.4 do surface)
    const surf = tokens['ap-surface'];
    const mix = mixAlpha(TW[bgKey], 0.6, surf);
    const ratio = contrast(fg, mix);
    const ok = ratio >= 4.5;
    const mark = ok ? 'ok' : 'FAIL';
    console.log(`  [${mark}] badge-${name.padEnd(7)} ${fgKey} on ${bgKey}@60% over ${surf} = ${ratio.toFixed(2)}:1`);
    if (!ok) failures.push({ badge: name, ratio, theme: 'dark' });
  }
  return failures;
}

function mixAlpha(top, alpha, bottom) {
  const [tr, tg, tb] = hexToRgb(top);
  const [br, bg_, bb] = hexToRgb(bottom);
  const r = Math.round(tr * alpha + br * (1 - alpha));
  const g = Math.round(tg * alpha + bg_ * (1 - alpha));
  const b = Math.round(tb * alpha + bb * (1 - alpha));
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

// --- Execução
const css = readFileSync(CSS_PATH, 'utf8');
const tokens = parseTokens(css);
const failDark  = runOnTheme('dark',  tokens.dark);
const failLight = runOnTheme('light', tokens.light);
const failBadge = runBadgesDark(tokens.dark);

const allFail = [...failDark, ...failLight, ...failBadge];
if (allFail.length) {
  console.error(`\nFALHOU: ${allFail.length} combinação(ões) abaixo do mínimo WCAG.`);
  process.exit(1);
} else {
  console.log('\nOK: todos os pares token/superfície passam AA para seu nível declarado.');
}
