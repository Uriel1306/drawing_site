import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { App } from './App';
import { CrashPage } from './pages/CrashPage';
import './index.css';

// Dropped from production builds, together with its fonts.
if (import.meta.env.DEV) void import('./theme/font-trial');

// One route for everything; the pages are declared in App. This kind of router is what makes `useBlocker` work.
const router = createBrowserRouter([{ path: '*', element: <App />, errorElement: <CrashPage /> }]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
