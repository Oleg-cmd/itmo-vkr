import type { ReactNode } from 'react';
import { TenantSelector } from './TenantSelector';

export type View = 'schema' | 'registry' | 'data' | 'live' | 'api' | 'tests';

interface Props {
  currentView: View;
  selectedTenant: string | null;
  onSelectTenant: (cloudId: string) => void;
  onNavigate: (view: View) => void;
  children: ReactNode;
}

const NAV_ITEMS: { view: View; label: string }[] = [
  { view: 'schema', label: 'Schema Explorer' },
  { view: 'registry', label: 'Registry & Metadata' },
  { view: 'data', label: 'Data Browser' },
  { view: 'live', label: 'Live Log' },
  { view: 'api', label: 'API Tester' },
  { view: 'tests', label: 'Test Runner' },
];

export function Layout({ currentView, selectedTenant, onSelectTenant, onNavigate, children }: Props) {
  return (
    <div className="layout">
      <aside className="sidebar">
        <h1>Debug Dashboard</h1>
        <TenantSelector selected={selectedTenant} onSelect={onSelectTenant} />
        <nav>
          {NAV_ITEMS.map(({ view, label }) => (
            <button
              key={view}
              className={currentView === view ? 'active' : ''}
              onClick={() => onNavigate(view)}
            >
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
