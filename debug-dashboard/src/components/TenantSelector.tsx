import { useEffect, useState } from 'react';
import { listTenants, type Tenant } from '../api';

interface Props {
  selected: string | null;
  onSelect: (cloudId: string) => void;
}

export function TenantSelector({ selected, onSelect }: Props) {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    listTenants()
      .then(setTenants)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <div className="empty">Failed to load tenants: {error}</div>;
  if (tenants.length === 0) return <div className="empty">No tenants</div>;

  return (
    <select value={selected ?? ''} onChange={(e) => onSelect(e.target.value)}>
      <option value="" disabled>Select tenant...</option>
      {tenants.map((t) => (
        <option key={t.cloud_id} value={t.cloud_id}>
          {t.cloud_id} {t.is_active ? '' : '(inactive)'}
        </option>
      ))}
    </select>
  );
}
