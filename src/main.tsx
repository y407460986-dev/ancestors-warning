import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { browserStorage } from './ui/haunt/lamp-store';
import { startLamp } from './ui/haunt/lamp';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root element in index.html');
}

// Step 11 L: the lamp is set before the first render. Night for everyone, unless the user chose daylight, or has not
// chosen yet and the system asks for more contrast. The choice stays in this browser.
let moreContrast = false;
try {
  moreContrast = window.matchMedia('(prefers-contrast: more)').matches;
} catch {
  // an old browser without matchMedia starts at night
}
document.documentElement.dataset.lamp = startLamp(browserStorage, moreContrast);

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
