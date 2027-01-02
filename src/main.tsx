import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import PWAControls from './PWAControls';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <PWAControls />
  </React.StrictMode>,
);
