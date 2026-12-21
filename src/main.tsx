import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { startSync } from './sync';
import { HomePage } from './pages/HomePage';
import { BeerPage } from './pages/BeerPage';
import { BrewPage } from './pages/BrewPage';
import { ComparePage } from './pages/ComparePage';
import { ImportPage } from './pages/ImportPage';
import { SettingsPage } from './pages/SettingsPage';

registerSW({ immediate: true });
startSync();
if (navigator.storage?.persist) void navigator.storage.persist();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <div className="app">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/ol/:beerId" element={<BeerPage />} />
          <Route path="/ol/:beerId/sammenlign" element={<ComparePage />} />
          <Route path="/brygg/:brewId" element={<BrewPage />} />
          <Route path="/importer" element={<ImportPage />} />
          <Route path="/innstillinger" element={<SettingsPage />} />
        </Routes>
      </div>
    </HashRouter>
  </StrictMode>,
);
