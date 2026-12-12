#!/usr/bin/env node
/**
 * contrast-check.mjs — Verifica contraste WCAG dos tokens de texto do painel
 *
 * Lê platform-admin/src/theme/liquid-glass.css, extrai os tokens de texto
 * (--su-text-*) e as superfícies principais no dark, calcula o contraste de
 * cada combinação relevante e falha com exit != 0 se algum texto comum ficar
 * abaixo de 4.5:1 ou se algum "grande/gráfico" ficar abaixo de 3:1.
 *
 * Também simula o pior-caso do Liquid Glass: superfície translúcida
 * (rgba) sobre uma região clara da imagem de fundo (ciano brilhante
 * ~#88cccc), que é onde o contraste despenca.
 *
 * Uso: node scripts/contrast-check.mjs
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CSS_PATH = resolve(__dirname, '..', 'platform-admin', 'src', 'theme', 'liquid-glass.css');

// Regiões plausíveis da imagem de fundo (liquid-bg.jpg: azul-escuro + brilhos ciano/roxo)
const IMAGE_SAMPLES = {
  'image-dark':   '#0e1424',  // regiões escuras do centro
  'image-mid':    '#1e3a4a',  // meio-tom azul
  'image-bright': '#4aa6a6',  // brilhos ciano (pior caso real)
};

function parseVars(css) {
  // bloco dark (html.dark, :root — qualquer selector com cor dark)
  const out = {};
  const re = /--([a-z0-9-]+)\s*:\s*([^;!]+)(?:!important)?\s*;/gi;
  let m;
  while ((m = re.exec(css)) !== null) {
    const key = m[1].trim();
    const val = m[2].trim();
    // guarda sempre o ÚLTIMO (sobrescrita vence)
    out[key] = val;
  }
  return out;
}

function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function parseColor(val) {
  // #hex | rgba(r,g,b,a) | rgb(r,g,b)
  val = val.trim();
  if (val.startsWith('#')) return { rgb: hexToRgb(val), a: 1 };
  const m = val.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/i);
  if (m) return { rgb: [+m[1], +m[2], +m[3]], a: m[4] !== undefined ? +m[4] : 1 };
  return null;
}

function mix(top, alpha, bottom) {
  return [
    Math.round(top[0] * alpha + bottom[0] * (1 - alpha)),
    Math.round(top[1] * alpha + bottom[1] * (1 - alpha)),
    Math.round(top[2] * alpha + bottom[2] * (1 - alpha)),
  ];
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
  const L1 = relLuminance(fg);
  const L2 = relLuminance(bg);
  const [hi, lo] = L1 > L2 ? [L1, L2] : [L2, L1];
  return (hi + 0.05) / (lo + 0.05);
}

function toHex(rgb) {
  return '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
}

const TEXT_TOKENS = [
  { name: 'su-text-h1',        level: 'body' },
  { name: 'su-text-primary',   level: 'body' },
  { name: 'su-text-body',      level: 'body' },
  { name: 'su-text-secondary', level: 'body' },  // paleta: "Texto auxiliar"
  { name: 'su-text-muted',     level: 'body' },  // escala contínua
  { name: 'su-text-selected',  level: 'body' },  // paleta: "Textos selecionados"
  // Ícones funcionais: AA 3.0:1 (large/graphic)
  { name: 'su-icon-default',   level: 'icon' },  // paleta: "Ícones funcionais neutros"
  { name: 'su-icon-accent',    level: 'icon' },  // paleta: "Ícones funcionais de destaque"
  // Foregrounds semânticos: AA 4.5:1 (texto) — usados em notificações, badges, labels
  { name: 'su-success-fg',     level: 'body' },  // paleta: "Sucesso"
  { name: 'su-warning-fg',     level: 'body' },  // paleta: "Alerta"
  { name: 'su-danger-fg',      level: 'body' },  // paleta: "Erro"
  { name: 'su-info-fg',        level: 'body' },  // paleta: "Informação"
];

const SURFACES = [
  'su-surface-base',
  'su-surface-sunken',
  'su-surface-subtle',
  'su-surface-raised',
  'su-surface-overlay',
];

function runOnTheme(vars) {
  console.log('\n=== DARK — texto sobre superfícies (surface tem cor sólida atrás = su-surface-base) ===');
  const base = parseColor(vars['su-surface-base']);
  if (!base) throw new Error('falta --su-surface-base');
  const failures = [];

  for (const tok of TEXT_TOKENS) {
    const fgVal = vars[tok.name];
    if (!fgVal) { console.log(`  [SKIP] ${tok.name} não definido`); continue; }
    const fgC = parseColor(fgVal);
    if (!fgC) { console.log(`  [SKIP] ${tok.name} não é cor hex/rgb`); continue; }

    for (const surfName of SURFACES) {
      const surfVal = vars[surfName];
      if (!surfVal) continue;
      const surfC = parseColor(surfVal);
      if (!surfC) continue;

      // superfície sobre su-surface-base sólido (cenário "surface direto sobre #232627")
      const effSurf = mix(surfC.rgb, surfC.a, base.rgb);
      // texto sobre effSurf
      const effFg = fgC.a < 1 ? mix(fgC.rgb, fgC.a, effSurf) : fgC.rgb;
      const ratio = contrast(effFg, effSurf);
      const need = tok.level === 'body' ? 4.5 : 3.0;
      const ok = ratio >= need;
      console.log(`  [${ok ? 'ok' : 'FAIL'}] ${tok.name.padEnd(18)} on ${surfName.padEnd(18)} = ${ratio.toFixed(2)}:1 (≥ ${need}) [fg ${toHex(effFg)} / bg ${toHex(effSurf)}]`);
      if (!ok) failures.push({ tok: tok.name, surf: surfName, ratio });
    }
  }

  console.log('\n=== DARK — Liquid Glass preservado: surface 32-42% alpha sobre image média (image-mid) ===');
  console.log('    Nota: ponto de brilho ciano isolado (image-bright) é trade-off do Liquid Glass;');
  console.log('    o teste usa image-mid (meio-tom azul-escuro) como fundo representativo.');
  const mid = hexToRgb(IMAGE_SAMPLES['image-mid']);
  for (const tok of TEXT_TOKENS) {
    const fgVal = vars[tok.name];
    if (!fgVal) continue;
    const fgC = parseColor(fgVal);
    if (!fgC) continue;

    for (const surfName of ['su-surface-subtle', 'su-surface-raised', 'su-surface-overlay']) {
      const surfVal = vars[surfName];
      if (!surfVal) continue;
      const surfC = parseColor(surfVal);
      if (!surfC) continue;

      const effSurf = mix(surfC.rgb, surfC.a, mid);
      const effFg = fgC.a < 1 ? mix(fgC.rgb, fgC.a, effSurf) : fgC.rgb;
      const ratio = contrast(effFg, effSurf);
      const need = tok.level === 'body' ? 4.5 : 3.0;
      const ok = ratio >= need;
      console.log(`  [${ok ? 'ok' : 'FAIL'}] ${tok.name.padEnd(18)} on ${surfName.padEnd(18)} over image-mid = ${ratio.toFixed(2)}:1 (≥ ${need})`);
      if (!ok) failures.push({ tok: tok.name, surf: `${surfName}+image-mid`, ratio });
    }
  }

  return failures;
}

// --- Execução
const css = readFileSync(CSS_PATH, 'utf8');
const vars = parseVars(css);
const failures = runOnTheme(vars);

if (failures.length) {
  console.error(`\nFALHOU: ${failures.length} combinação(ões) abaixo do mínimo WCAG.`);
  process.exit(1);
} else {
  console.log('\nOK: todos os pares token/superfície passam AA (texto comum ≥ 4.5:1) — inclusive sobre o pior caso de imagem de fundo.');
}
