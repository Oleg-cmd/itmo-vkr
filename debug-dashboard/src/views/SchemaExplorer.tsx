import { useEffect, useState } from 'react';
import { getTenantSchema, type TableSchema } from '../api';

interface Props { cloudId: string }

export function SchemaExplorer({ cloudId }: Props) {
  const [tables, setTables] = useState<TableSchema[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setError('');
    getTenantSchema(cloudId)
      .then(setTables)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [cloudId]);

  if (loading) return <div className="empty">Loading schema...</div>;
  if (error) return <div className="empty">Error: {error}</div>;
  if (tables.length === 0) return <div className="empty">No tables found</div>;

  const isSystem = (name: string) => name.startsWith('_');

  return (
    <div>
      <h2>Schema Explorer</h2>
      <p style={{ color: '#a0a0c0', marginBottom: 16 }}>
        {tables.length} tables in tenant {cloudId}
      </p>
      {tables.map((t) => (
        <details key={t.directory} className={isSystem(t.directory) ? 'system-table' : ''}>
          <summary>
            {t.directory}
            <span style={{ color: '#666', marginLeft: 8 }}>({t.columns.length} cols)</span>
          </summary>
          <div className="schema-content">
            <table>
              <thead>
                <tr><th>Column</th><th>Type</th><th>Nullable</th><th>Default</th><th>FK</th></tr>
              </thead>
              <tbody>
                {t.columns.map((c) => {
                  const fk = t.foreignKeys.find((f) => f.from_column === c.column_name);
                  return (
                    <tr key={c.column_name}>
                      <td>{c.column_name}</td>
                      <td><code>{c.data_type}</code></td>
                      <td>{c.is_nullable === 'YES' ? 'yes' : 'no'}</td>
                      <td><code>{c.column_default ?? '-'}</code></td>
                      <td>{fk && <span className="fk-badge">{fk.to_table}.id</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {t.indexes.length > 0 && (
              <div className="index-list">
                Indexes: {t.indexes.map((i) => i.indexname).join(', ')}
              </div>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
