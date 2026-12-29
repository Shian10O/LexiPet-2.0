
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/approved-ui.css';
import './styles/soft-pet-shell.css';
import './styles/companion-ux.css';
import './styles/learning-closure.css';
import petStyles from './styles/soft-pet.css?inline';
import lifeBodyStyles from './styles/pet-life-body.css?inline';
import lifeToyStyles from './styles/pet-life-toys.css?inline';
import { installSoftPetStyles } from './services/softPetAssets';
installSoftPetStyles(petStyles + lifeBodyStyles + lifeToyStyles);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
