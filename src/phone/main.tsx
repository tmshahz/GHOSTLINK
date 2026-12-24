import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './phone.css';

// iOS Safari ignores user-scalable=no: without this a pinch on the map zooms the whole page.
document.addEventListener('gesturestart', (e) => e.preventDefault());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
