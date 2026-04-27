import { useEffect, useMemo, useRef, useState } from 'react';

const DEFAULT_ENDPOINT = 'http://localhost:8080/api/v1/logs/stream';

function normalizeLevel(level) {
  return String(level || 'log').toLowerCase();
}

function formatTime(timestamp) {
  if (!timestamp) return new Date().toLocaleTimeString();

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;

  return date.toLocaleString();
}

function createLogEntry(payload, fallbackLevel = 'log') {
  return {
    id: payload?.id ?? crypto.randomUUID(),
    timestamp: payload?.timestamp ?? new Date().toISOString(),
    level: normalizeLevel(payload?.level ?? fallbackLevel),
    message: payload?.message ?? JSON.stringify(payload)
  };
}

function parseEventData(event, fallbackLevel) {
  try {
    return createLogEntry(JSON.parse(event.data), fallbackLevel);
  } catch {
    return {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level: normalizeLevel(fallbackLevel),
      message: event.data || 'Received invalid JSON from stream'
    };
  }
}

export default function App() {
  const [endpoint, setEndpoint] = useState(DEFAULT_ENDPOINT);
  const [status, setStatus] = useState('disconnected');
  const [logs, setLogs] = useState([]);
  const [filter, setFilter] = useState('');
  const [isPaused, setIsPaused] = useState(false);

  const eventSourceRef = useRef(null);
  const isPausedRef = useRef(false);
  const logEndRef = useRef(null);

  const addLog = (entry) => {
    if (isPausedRef.current) return;
    setLogs((currentLogs) => [...currentLogs, entry]);
  };

  const disconnect = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setStatus('disconnected');
  };

  const connect = () => {
    const streamUrl = endpoint.trim();
    if (!streamUrl || status === 'connecting' || status === 'connected') return;

    disconnect();
    setStatus('connecting');

    const source = new EventSource(streamUrl);
    eventSourceRef.current = source;

    source.addEventListener('open', () => {
      setStatus('connected');
    });

    source.addEventListener('connected', (event) => {
      setStatus('connected');
      addLog(parseEventData(event, 'info'));
    });

    source.addEventListener('log', (event) => {
      addLog(parseEventData(event, 'log'));
    });

    source.addEventListener('error', (event) => {
      setStatus('error');

      if (event.data) {
        addLog(parseEventData(event, 'error'));
      } else {
        addLog({
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          level: 'error',
          message: 'Stream connection error. The browser may retry automatically.'
        });
      }
    });
  };

  const clearLogs = () => {
    setLogs([]);
  };

  const togglePause = () => {
    setIsPaused((currentValue) => {
      const nextValue = !currentValue;
      isPausedRef.current = nextValue;
      return nextValue;
    });
  };

  const filteredLogs = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return logs;

    return logs.filter((log) => {
      return (
        log.message.toLowerCase().includes(query) ||
        log.level.toLowerCase().includes(query)
      );
    });
  }, [filter, logs]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [filteredLogs]);

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  return (
    <main className="app-shell">
      <section className="hero-card">
        <div>
          <p className="eyebrow">Live SSE monitor</p>
          <h1>Backend Log Stream</h1>
          <p className="hero-copy">
            Connect to a Server-Sent Events endpoint and watch logs arrive in a
            focused terminal dashboard.
          </p>
        </div>

        <div className={`status-pill status-${status}`}>
          <span />
          {status}
        </div>
      </section>

      <section className="controls-card">
        <label className="field endpoint-field">
          <span>Stream endpoint</span>
          <input
            value={endpoint}
            onChange={(event) => setEndpoint(event.target.value)}
            placeholder={DEFAULT_ENDPOINT}
          />
        </label>

        <div className="button-row">
          <button className="primary-button" onClick={connect}>
            Connect
          </button>
          <button className="danger-button" onClick={disconnect}>
            Disconnect
          </button>
        </div>
      </section>

      <section className="toolbar">
        <label className="field search-field">
          <span>Search logs</span>
          <input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter by level or message..."
          />
        </label>

        <div className="button-row">
          <button className="ghost-button" onClick={togglePause}>
            {isPaused ? 'Resume' : 'Pause'}
          </button>
          <button className="ghost-button" onClick={clearLogs}>
            Clear Logs
          </button>
        </div>
      </section>

      <section className="terminal-card">
        <div className="terminal-header">
          <div className="window-actions">
            <span className="dot red" />
            <span className="dot yellow" />
            <span className="dot green" />
          </div>
          <div className="terminal-title">
            {filteredLogs.length} visible / {logs.length} total
          </div>
          {isPaused && <div className="pause-badge">Paused</div>}
        </div>

        <div className="log-table" aria-live="polite">
          {filteredLogs.length === 0 ? (
            <div className="empty-state">
              <strong>No logs yet</strong>
              <span>Connect to a stream or adjust your search filter.</span>
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div className="log-row" key={log.id}>
                <time>{formatTime(log.timestamp)}</time>
                <span className={`level level-${normalizeLevel(log.level)}`}>
                  {log.level}
                </span>
                <p>{log.message}</p>
              </div>
            ))
          )}
          <div ref={logEndRef} />
        </div>
      </section>
    </main>
  );
}
