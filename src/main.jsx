import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

// When running inside a native Capacitor Android/iOS container, route relative /api calls to the live backend
const isNativeApp = Boolean(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.());
const NATIVE_API_ORIGIN = 'https://raeflow.onrender.com';
if (isNativeApp) {
  window.__RAEFLOW_API_BASE__ = NATIVE_API_ORIGIN;
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return origFetch(`${NATIVE_API_ORIGIN}${input}`, init);
    }
    return origFetch(input, init);
  };
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, color: '#fff', fontFamily: 'sans-serif', background: '#090812', minHeight: '100vh' }}>
          <h2 style={{ color: '#f472b6' }}>RaeFlow encountered an error</h2>
          <pre style={{ whiteSpace: 'pre-wrap', color: '#fca5a5', fontSize: 13 }}>
            {String(this.state.error?.stack || this.state.error)}
          </pre>
          <button
            onClick={() => {
              localStorage.clear();
              window.location.reload();
            }}
            style={{ marginTop: 12, padding: '8px 16px', borderRadius: 999, border: 'none', background: '#fff', color: '#000', fontWeight: 700, cursor: 'pointer' }}
          >
            Reset & Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
