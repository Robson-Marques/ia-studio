import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
// Kit local (substitui o Studio UX). ui.css = tokens estruturais + utilitários;
// liquid-glass.css = cores dos tokens --su-* no tema escuro + vidro (DEPOIS do
// ui.css de propósito). configureTheme namespaça o storage; applyTheme espelha
// accent+tema salvos ANTES do 1º render (evita flash). ToastProvider no topo.
import './ui/ui.css';
// A anatomia do Liquid Glass (@liqui-design/glass/styles.css) é importada no
// topo do index.css. Aqui só os tokens de cor do perfil do usuário.
import './theme/liquid-glass.css';
import { LiquiThemeProvider, prismGlassTheme } from '@liqui-design/glass';
import { configureTheme, applyTheme, ToastProvider } from './ui';

configureTheme({ namespace: 'ia-studio' });
applyTheme();

// Perfil do usuário: Glossy Dark (finish prism) + Crystal Glass 32% (frost).
// injectTokens=false: as cores --lq-* moram no liquid-glass.css (perfil), não
// são sobrescritas em runtime.
const glassTheme = { ...prismGlassTheme, frost: 0.32 };

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LiquiThemeProvider theme={{ glass: glassTheme }} injectTokens={false}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </LiquiThemeProvider>
  </React.StrictMode>,
);
