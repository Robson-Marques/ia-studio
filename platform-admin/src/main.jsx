import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
// Kit local (substitui o Studio UX). ui.css = tokens estruturais + utilitários;
// liquid-glass.css = cores dos tokens --su-* no tema escuro + vidro (DEPOIS do
// ui.css de propósito). configureTheme namespaça o storage; applyTheme espelha
// accent+tema salvos ANTES do 1º render (evita flash). ToastProvider no topo.
import './ui/ui.css';
import './theme/liquid-glass.css';
import { configureTheme, applyTheme, ToastProvider } from './ui';

configureTheme({ namespace: 'ia-studio' });
applyTheme();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </React.StrictMode>,
);
