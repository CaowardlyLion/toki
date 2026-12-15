import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/lato/300.css';
import '@fontsource/lato/400.css';
import '@fontsource/lato/400-italic.css';
import '@fontsource/lato/700.css';
import '@fontsource/lato/700-italic.css';
import './styles.css';
import { installScrollActivity } from './scrollActivity.ts';
import { getDesktopBridge, installWindowActivity } from './windowActivity.ts';
import { App } from './App.tsx';

const desktop = getDesktopBridge(window);
if (desktop?.hiddenTitleBar) {
  document.documentElement.classList.add('hidden-title-bar');
}
if (desktop?.vibrancy) {
  document.documentElement.classList.add('desktop-vibrancy');
}

installScrollActivity();
installWindowActivity(window, document);

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
