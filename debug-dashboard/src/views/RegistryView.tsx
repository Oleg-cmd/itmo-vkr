import { useEffect, useState } from 'react';
import { getRegistry, getFieldMeta, type RegistryRow, type FieldMetaRow } from '../api';

interface Props { cloudId: string }

export function RegistryView({ cloudId }: Props) {
  const [registry, setRegistry] = useState<RegistryRow[]>([]);
  const [fieldMeta, setFieldMeta] = useState<FieldMetaRow[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    getRegistry(cloudId)
      .then(setRegistry)
      .catch((e: Error) => setError(e.message));
  }, [cloudId]);

  useEffect(() => {
    getFieldMeta(cloudId, selectedTable || undefined)
      .then(setFieldMeta)
      .catch(() => setFieldMeta([]));
  }, [cloudId, selectedTable]);

  if (error) return <div className="empty">Error: {error}</div>;

  return (
    <div>
      <h2>Registry</h2>
      <div className="table-wrapper">
        <table>
          <thead>
            <tr><th>Table</th><th>Display Name</th><th>Kind</th><th>Module</th><th>Fixed</th></tr>
          </thead>
          <tbody>
            {registry.map((r) => (
              <tr key={r.directory}>
                <td>{r.directory}</td>
                <td>{r.display_name}</td>
                <td>{r.kind}</td>
                <td>{r.module}</td>
                <td>{r.is_fixed ? 'yes' : 'no'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 style={{ marginTop: 32 }}>Field Metadata</h2>
      <select
        value={selectedTable}
        onChange={(e) => setSelectedTable(e.target.value)}
        style={{ marginBottom: 12, padding: '4px 8px', background: '#0f3460', color: '#e0e0e0', border: '1px solid #533483', borderRadius: 4 }}
      >
        <option value="">All tables</option>
        {registry.map((r) => (
          <option key={r.directory} value={r.directory}>{r.directory}</option>
        ))}
      </select>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr><th>Table</th><th>Column</th><th>Display Name</th><th>Order</th><th>Visible</th><th>Required</th></tr>
          </thead>
          <tbody>
            {fieldMeta.map((f) => (
              <tr key={`${f.directory}-${f.column_name}`}>
                <td>{f.directory}</td>
                <td>{f.column_name}</td>
                <td>{f.display_name}</td>
                <td>{f.sort_order}</td>
                <td>{f.is_visible ? 'yes' : 'no'}</td>
                <td>{f.is_required ? 'yes' : 'no'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
