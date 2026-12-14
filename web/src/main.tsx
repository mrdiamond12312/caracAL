import React from 'react';
import { createRoot } from 'react-dom/client';

import LivePage from '@/pages/live';
import './global.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LivePage />
  </React.StrictMode>,
);
