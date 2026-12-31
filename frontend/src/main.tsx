import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { SiteConfigProvider } from './config/SiteConfigProvider';
import './index.css';

// Dropped from production builds, together with its fonts.
if (import.meta.env.DEV) void import('./theme/font-trial');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SiteConfigProvider>
        <App />
      </SiteConfigProvider>
    </BrowserRouter>
  </StrictMode>,
);
