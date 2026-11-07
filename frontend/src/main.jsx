import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { LanguageProvider } from './i18n.jsx';
import './theme.css';
import { applyTheme, loadTheme } from './theme.js';

// نطبّق المظهر المحفوظ قبل أول رسم لتجنب الوميض
applyTheme(loadTheme());

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </React.StrictMode>
);
