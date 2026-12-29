import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { Cursor3DLayer } from './components/Cursor3DLayer.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary
    fullScreen
    title="BriefReady ran into an unexpected error"
    description="Try resetting the app. Your saved briefs are safely stored."
  >
    <App />
    <Cursor3DLayer />
  </ErrorBoundary>
);
