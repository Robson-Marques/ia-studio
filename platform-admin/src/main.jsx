import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
// Kit local (substitui o Studio UX externo descontinuado). Tokens + utilitários
// estruturais (espaço, raio, tipografia) + classes do shell (.su-appshell,
// .su-sidebar, .su-topbar) + canvas com imagem de fundo que o Liquid Glass refrata.
import './components/ds/tokens.css';
import './components/ds/appshell.css';
import { configureTheme, applyTheme, ToastProvider } from './components/ds';

configureTheme({ namespace: 'ia-studio' });
applyTheme();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </React.StrictMode>,
);
