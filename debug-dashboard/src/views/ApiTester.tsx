import { useState, useCallback, useEffect } from 'react';

interface ApiEndpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  group: string;
  description: string;
  body?: string;
}

const ENDPOINTS: ApiEndpoint[] = [
  // Health
  { method: 'GET', path: '/api/v1/health', group: 'Health', description: 'Health check' },

  // Tenant
  { method: 'POST', path: '/api/v1/tenants/bootstrap', group: 'Tenant', description: 'Bootstrap tenant schema' },

  // Catalog — Directories
  { method: 'GET', path: '/api/v1/catalog/directories', group: 'Catalog', description: 'List all directories' },
  { method: 'GET', path: '/api/v1/catalog/directories/companies', group: 'Catalog', description: 'Get directory schema' },
  { method: 'POST', path: '/api/v1/catalog/directories', group: 'Catalog', description: 'Create directory',
    body: JSON.stringify({ name: 'projects', displayName: 'Projects', kind: 'custom' }, null, 2) },
  { method: 'DELETE', path: '/api/v1/catalog/directories/projects', group: 'Catalog', description: 'Delete directory' },

  // Catalog — Fields
  { method: 'POST', path: '/api/v1/catalog/directories/companies/fields', group: 'Catalog', description: 'Add field',
    body: JSON.stringify({ name: 'website', type: 'text', displayName: 'Website' }, null, 2) },
  { method: 'PUT', path: '/api/v1/catalog/directories/companies/fields/website', group: 'Catalog', description: 'Update field meta',
    body: JSON.stringify({ displayName: 'Company Website', isVisible: true }, null, 2) },
  { method: 'DELETE', path: '/api/v1/catalog/directories/companies/fields/website', group: 'Catalog', description: 'Delete field' },

  // Catalog — Relations
  { method: 'GET', path: '/api/v1/catalog/directories/companies/relations', group: 'Catalog', description: 'List relations' },
  { method: 'POST', path: '/api/v1/catalog/relations', group: 'Catalog', description: 'Create junction relation',
    body: JSON.stringify({ type: 'junction', directoryA: 'companies', directoryB: 'contacts' }, null, 2) },
  { method: 'POST', path: '/api/v1/catalog/relations', group: 'Catalog', description: 'Create FK relation',
    body: JSON.stringify({ type: 'fk', fromDirectory: 'contacts', column: 'company_id', toDirectory: 'companies' }, null, 2) },
  { method: 'DELETE', path: '/api/v1/catalog/relations', group: 'Catalog', description: 'Delete relation',
    body: JSON.stringify({ type: 'junction', directoryA: 'companies', directoryB: 'contacts' }, null, 2) },

  // CRM — Records
  { method: 'GET', path: '/api/v1/crm/companies?page=1&limit=20&sort=id&order=asc', group: 'CRM Records', description: 'List records' },
  { method: 'GET', path: '/api/v1/crm/companies/1', group: 'CRM Records', description: 'Get record by ID' },
  { method: 'POST', path: '/api/v1/crm/companies', group: 'CRM Records', description: 'Create record',
    body: JSON.stringify({ name: 'Acme Corp' }, null, 2) },
  { method: 'PUT', path: '/api/v1/crm/companies/1', group: 'CRM Records', description: 'Update record',
    body: JSON.stringify({ name: 'Acme Corporation' }, null, 2) },
  { method: 'DELETE', path: '/api/v1/crm/companies/1', group: 'CRM Records', description: 'Delete record (soft)' },
  { method: 'POST', path: '/api/v1/crm/companies/query', group: 'CRM Records', description: 'Query with filters',
    body: JSON.stringify({
      filter: { logicOperator: 'AND', conditions: [{ field: 'name', operator: 'contains', value: 'Corp' }] },
      page: 1, limit: 20, sort: 'id', order: 'asc',
    }, null, 2) },

  // CRM — Contacts example
  { method: 'POST', path: '/api/v1/crm/contacts', group: 'CRM Records', description: 'Create contact',
    body: JSON.stringify({ first_name: 'John', last_name: 'Doe', email: 'john@example.com', phone: '+1234567890' }, null, 2) },

  // CRM — Links
  { method: 'GET', path: '/api/v1/crm/companies/1/linked/contacts', group: 'CRM Links', description: 'List linked records' },
  { method: 'POST', path: '/api/v1/crm/companies/1/link', group: 'CRM Links', description: 'Link records',
    body: JSON.stringify({ targetDirectory: 'contacts', targetId: 1 }, null, 2) },
  { method: 'DELETE', path: '/api/v1/crm/companies/1/linked/contacts/1', group: 'CRM Links', description: 'Unlink records' },

  // CRM — Comments
  { method: 'GET', path: '/api/v1/crm/companies/1/comments', group: 'CRM Comments', description: 'List comments' },
  { method: 'POST', path: '/api/v1/crm/companies/1/comments', group: 'CRM Comments', description: 'Add comment',
    body: JSON.stringify({ content: 'This is a test comment' }, null, 2) },
  { method: 'PUT', path: '/api/v1/crm/companies/1/comments/1', group: 'CRM Comments', description: 'Update comment',
    body: JSON.stringify({ content: 'Updated comment text' }, null, 2) },
  { method: 'DELETE', path: '/api/v1/crm/companies/1/comments/1', group: 'CRM Comments', description: 'Delete comment' },

  // CRM — Jira Links
  { method: 'GET', path: '/api/v1/crm/companies/1/jira-links', group: 'Jira Links', description: 'List Jira links' },
  { method: 'POST', path: '/api/v1/crm/companies/1/jira-links', group: 'Jira Links', description: 'Link to Jira issue',
    body: JSON.stringify({ issueId: '10001' }, null, 2) },
  { method: 'DELETE', path: '/api/v1/crm/companies/1/jira-links/10001', group: 'Jira Links', description: 'Unlink Jira issue' },

  // Migration
  { method: 'POST', path: '/api/v1/migration/prepare', group: 'Migration', description: 'Prepare migration',
    body: JSON.stringify({ cloudId: 'my-cloud-id', clientKey: 'legacy-client-key' }, null, 2) },
  { method: 'POST', path: '/api/v1/migration/execute', group: 'Migration', description: 'Execute migration',
    body: JSON.stringify({ cloudId: 'my-cloud-id', clientKey: 'legacy-client-key' }, null, 2) },
  { method: 'GET', path: '/api/v1/migration/status/my-cloud-id', group: 'Migration', description: 'Migration status' },

  // Resolve
  { method: 'GET', path: '/api/v1/platform/resolve?ref=crm:companies:1', group: 'Resolve', description: 'Resolve entity reference' },
];

const METHOD_COLORS: Record<string, string> = {
  GET: '#4fc3f7',
  POST: '#81c784',
  PUT: '#ffb74d',
  DELETE: '#e57373',
};

interface ApiResponse {
  status: number;
  statusText: string;
  body: string;
  durationMs: number;
}

export function ApiTester({ cloudId }: { cloudId: string | null }) {
  const [selectedEndpoint, setSelectedEndpoint] = useState<ApiEndpoint | null>(null);
  const [editablePath, setEditablePath] = useState('');
  const [editableBody, setEditableBody] = useState('');
  const [editableCloudId, setEditableCloudId] = useState(cloudId ?? 'my-test-tenant');
  const [response, setResponse] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(['CRM Records']));

  useEffect(() => { if (cloudId) setEditableCloudId(cloudId); }, [cloudId]);

  const selectEndpoint = useCallback((ep: ApiEndpoint) => {
    setSelectedEndpoint(ep);
    setEditablePath(ep.path);
    setEditableBody(ep.body ?? '');
    setResponse(null);
  }, []);

  const toggleGroup = useCallback((group: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  }, []);

  const executeRequest = useCallback(async () => {
    if (!selectedEndpoint) return;
    setLoading(true);
    const start = Date.now();

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-cloud-id': editableCloudId,
        'x-account-id': 'debug-user',
      };

      const opts: RequestInit = { method: selectedEndpoint.method, headers };
      if (editableBody && ['POST', 'PUT'].includes(selectedEndpoint.method)) {
        opts.body = editableBody;
      }

      const res = await fetch(editablePath, opts);
      const text = await res.text();
      let formatted: string;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        formatted = text;
      }

      setResponse({
        status: res.status,
        statusText: res.statusText,
        body: formatted,
        durationMs: Date.now() - start,
      });
    } catch (e) {
      setResponse({
        status: 0,
        statusText: 'Network Error',
        body: String(e),
        durationMs: Date.now() - start,
      });
    } finally {
      setLoading(false);
    }
  }, [selectedEndpoint, editablePath, editableBody, editableCloudId]);

  // Group endpoints
  const groups = ENDPOINTS.reduce<Record<string, ApiEndpoint[]>>((acc, ep) => {
    (acc[ep.group] ??= []).push(ep);
    return acc;
  }, {});

  return (
    <div style={{ display: 'flex', gap: 16, height: 'calc(100vh - 80px)' }}>
      {/* Left: endpoint list */}
      <div style={{ width: 360, overflowY: 'auto', flexShrink: 0 }}>
        <h2>API Tester</h2>
        {!cloudId && (
          <div className="empty" style={{ fontSize: 12, padding: 8 }}>
            Select a tenant for tenant-scoped endpoints
          </div>
        )}
        {Object.entries(groups).map(([group, eps]) => (
          <div key={group} style={{ marginBottom: 4 }}>
            <div
              onClick={() => toggleGroup(group)}
              style={{
                cursor: 'pointer', padding: '6px 8px', background: '#16213e',
                borderRadius: 4, fontWeight: 600, fontSize: 13, color: '#a0a0c0',
                userSelect: 'none',
              }}
            >
              {expandedGroups.has(group) ? '\u25BC' : '\u25B6'} {group} ({eps.length})
            </div>
            {expandedGroups.has(group) && eps.map((ep, i) => (
              <div
                key={i}
                onClick={() => selectEndpoint(ep)}
                style={{
                  padding: '4px 8px 4px 16px', cursor: 'pointer', fontSize: 12,
                  fontFamily: 'monospace', display: 'flex', gap: 6, alignItems: 'center',
                  background: selectedEndpoint === ep ? 'rgba(233, 69, 96, 0.15)' : 'transparent',
                  borderRadius: 2,
                }}
              >
                <span style={{
                  color: METHOD_COLORS[ep.method], fontWeight: 700, minWidth: 48,
                }}>{ep.method}</span>
                <span style={{ color: '#e0e0e0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {ep.description}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Right: request/response */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        {!selectedEndpoint ? (
          <div className="empty">Select an endpoint from the list</div>
        ) : (
          <>
            {/* Cloud ID header */}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ color: '#a0a0c0', fontSize: 12, minWidth: 72 }}>x-cloud-id:</span>
              <input
                type="text"
                value={editableCloudId}
                onChange={(e) => setEditableCloudId(e.target.value)}
                placeholder="cloud-id for FIT bypass"
                style={{
                  flex: 1, padding: '4px 8px', background: '#0f3460', color: '#e0e0e0',
                  border: '1px solid #533483', borderRadius: 4, fontFamily: 'monospace', fontSize: 12,
                }}
              />
            </div>

            {/* URL bar */}
            <div style={{ display: 'flex', gap: 8 }}>
              <span style={{
                padding: '6px 12px', background: '#0f3460', borderRadius: 4,
                color: METHOD_COLORS[selectedEndpoint.method], fontWeight: 700, fontFamily: 'monospace',
              }}>
                {selectedEndpoint.method}
              </span>
              <input
                type="text"
                value={editablePath}
                onChange={(e) => setEditablePath(e.target.value)}
                style={{
                  flex: 1, padding: '6px 10px', background: '#0f3460', color: '#e0e0e0',
                  border: '1px solid #533483', borderRadius: 4, fontFamily: 'monospace', fontSize: 13,
                }}
              />
              <button
                onClick={() => void executeRequest()}
                disabled={loading}
                style={{
                  padding: '6px 20px', background: '#e94560', color: '#fff',
                  border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 600,
                }}
              >
                {loading ? 'Sending...' : 'Send'}
              </button>
            </div>

            {/* Body editor */}
            {['POST', 'PUT'].includes(selectedEndpoint.method) && (
              <div>
                <div style={{ color: '#a0a0c0', fontSize: 12, marginBottom: 4 }}>Request Body (JSON)</div>
                <textarea
                  value={editableBody}
                  onChange={(e) => setEditableBody(e.target.value)}
                  rows={Math.min(12, (editableBody.split('\n').length || 1) + 1)}
                  style={{
                    width: '100%', padding: 10, background: '#0f3460', color: '#e0e0e0',
                    border: '1px solid #533483', borderRadius: 4, fontFamily: 'monospace',
                    fontSize: 13, resize: 'vertical',
                  }}
                />
              </div>
            )}

            {/* Response */}
            {response && (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 8 }}>
                  <span style={{
                    color: response.status >= 500 ? '#e57373'
                         : response.status >= 400 ? '#ffb74d'
                         : response.status >= 200 ? '#81c784' : '#e57373',
                    fontWeight: 700, fontFamily: 'monospace',
                  }}>
                    {response.status} {response.statusText}
                  </span>
                  <span style={{ color: '#666', fontSize: 12 }}>{response.durationMs}ms</span>
                </div>
                <pre style={{
                  flex: 1, overflow: 'auto', padding: 12, background: '#0a0a1a',
                  border: '1px solid #0f3460', borderRadius: 4, fontFamily: 'monospace',
                  fontSize: 13, color: '#e0e0e0', margin: 0, whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}>
                  {response.body}
                </pre>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
