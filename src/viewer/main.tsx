import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installFonts } from './theme/fonts';
import './theme/base.css';
import './theme/trace.css';
import './lib/safeStorage';

installFonts();
createRoot(document.getElementById('root')!).render(<App />);
