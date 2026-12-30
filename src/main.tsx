import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.scss';

createRoot(document.getElementById('root') as HTMLElement).render(<App />);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Lets the app be installed from the browser and opened without a network.
  void navigator.serviceWorker.register('./sw.js').catch(() => {});
}
