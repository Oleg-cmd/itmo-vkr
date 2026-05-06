import { useEffect, useState, useRef, useCallback } from 'react';
import { createEventSource, type StreamEvent } from '../api';

interface LogEntry {
  id: number;
  type: 'http' | 'event';
  time: string;
  data: Record<string, unknown>;
}

const MAX_ENTRIES = 200;
let nextId = 0;

export function LiveLog() {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [connected, setConnected] = useState(false);
  const [showHttp, setShowHttp] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [search, setSearch] = useState('');
  const esRef = useRef<EventSource | null>(null);

  const addEntry = useCallback((event: StreamEvent) => {
    const entry: LogEntry = {
      id: nextId++,
      type: event.type,
      time: new Date().toLocaleTimeString(),
      data: event.data,
    };
    setEntries((prev) => [entry, ...prev].slice(0, MAX_ENTRIES));
  }, []);

  useEffect(() => {
    const es = createEventSource();
    esRef.current = es;

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (e) => {
      try {
        const parsed: StreamEvent = JSON.parse(e.data);
        addEntry(parsed);
      } catch { /* ignore malformed */ }
    };

    return () => { es.close(); esRef.current = null; };
  }, [addEntry]);

  const filtered = entries.filter((e) => {
    if (e.type === 'http' && !showHttp) return false;
    if (e.type === 'event' && !showEvents) return false;
    if (search) {
      const text = JSON.stringify(e.data).toLowerCase();
      if (!text.includes(search.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div>
      <h2>
        Live Log{' '}
        <span className={connected ? 'connected' : 'disconnected'}>
          {connected ? 'connected' : 'disconnected'}
        </span>
      </h2>

      <div className="log-filters">
        <label>
          <input type="checkbox" checked={showHttp} onChange={(e) => setShowHttp(e.target.checked)} />
          HTTP
        </label>
        <label>
          <input type="checkbox" checked={showEvents} onChange={(e) => setShowEvents(e.target.checked)} />
          Events
        </label>
        <input
          type="text"
          placeholder="Filter..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span style={{ color: '#666' }}>{filtered.length} entries</span>
      </div>

      {filtered.length === 0 && <div className="empty">Waiting for events...</div>}

      {filtered.map((e) => (
        <div key={e.id} className="log-entry">
          <span className="log-time">{e.time}</span>
          <span className={`log-badge ${e.type === 'http' ? 'badge-http' : 'badge-event'}`}>
            {e.type === 'http' ? 'HTTP' : 'EVENT'}
          </span>
          {e.type === 'http' ? (
            <HttpEntry data={e.data} />
          ) : (
            <EventEntry data={e.data} />
          )}
        </div>
      ))}
    </div>
  );
}

function HttpEntry({ data }: { data: Record<string, unknown> }) {
  const status = Number(data['status'] ?? 0);
  const statusClass = status >= 500 ? 'status-5xx' : status >= 400 ? 'status-4xx' : 'status-2xx';

  return (
    <>
      <span className={statusClass}>{String(data['method'])} {String(data['path'])}</span>
      <span className={statusClass}>{status}</span>
      <span style={{ color: '#666' }}>{String(data['latencyMs'])}ms</span>
      {data['cloudId'] && <span style={{ color: '#533483' }}>{String(data['cloudId'])}</span>}
    </>
  );
}

function EventEntry({ data }: { data: Record<string, unknown> }) {
  return (
    <>
      <span style={{ color: '#81c784' }}>{String(data['eventType'] ?? '')}</span>
      <span style={{ color: '#666' }}>
        {String(data['module'])}.{String(data['directory'])}
        {data['recordId'] ? `#${String(data['recordId'])}` : ''}
      </span>
    </>
  );
}
