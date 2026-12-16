import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installFonts } from './theme/fonts';
import './theme/base.css';
import './theme/chrome.css';
// the stone (plates, era names): after base and chrome so it wins ties
import './theme/stone.css';
import './lib/safeStorage';

installFonts();
createRoot(document.getElementById('root')!).render(<App />);
