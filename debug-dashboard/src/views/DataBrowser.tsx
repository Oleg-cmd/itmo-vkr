import { useEffect, useState } from 'react';
import { getRegistry, getTableRecords, type RegistryRow } from '../api';

interface Props { cloudId: string }

export function DataBrowser({ cloudId }: Props) {
  const [tables, setTables] = useState<RegistryRow[]>([]);
  const [selectedTable, setSelectedTable] = useState('');
  const [records, setRecords] = useState<Record<string, unknown>[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const limit = 20;

  useEffect(() => {
    getRegistry(cloudId).then(setTables).catch(() => setTables([]));
    setSelectedTable('');
    setRecords([]);
  }, [cloudId]);

  useEffect(() => {
    if (!selectedTable) { setRecords([]); return; }
    setLoading(true);
    getTableRecords(cloudId, selectedTable, page, limit)
      .then((res) => {
        setRecords(res.data);
        setTotal(res.pagination.total);
      })
      .catch(() => setRecords([]))
      .finally(() => setLoading(false));
  }, [cloudId, selectedTable, page]);

  const columns = records.length > 0 ? Object.keys(records[0]!) : [];
  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      <h2>Data Browser</h2>
      <select
        value={selectedTable}
        onChange={(e) => { setSelectedTable(e.target.value); setPage(1); }}
        style={{ marginBottom: 12, padding: '4px 8px', background: '#0f3460', color: '#e0e0e0', border: '1px solid #533483', borderRadius: 4 }}
      >
        <option value="">Select table...</option>
        {tables.map((t) => (
          <option key={t.directory} value={t.directory}>{t.directory}</option>
        ))}
      </select>

      {selectedTable && <span style={{ color: '#a0a0c0', marginLeft: 12 }}>{total} records</span>}

      {loading && <div className="empty">Loading...</div>}

      {!loading && records.length > 0 && (
        <>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {records.map((r, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td key={c}>
                        {typeof r[c] === 'object' ? JSON.stringify(r[c]) : String(r[c] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
            <span style={{ color: '#a0a0c0' }}>Page {page} of {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </>
      )}

      {!loading && selectedTable && records.length === 0 && (
        <div className="empty">No records in {selectedTable}</div>
      )}
    </div>
  );
}
