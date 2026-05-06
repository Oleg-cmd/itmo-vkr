import { useState, useEffect, useCallback } from 'react';
import { Layout, type View } from './components/Layout';
import { SchemaExplorer } from './views/SchemaExplorer';
import { RegistryView } from './views/RegistryView';
import { DataBrowser } from './views/DataBrowser';
import { LiveLog } from './views/LiveLog';
import { ApiTester } from './views/ApiTester';
import { TestRunner } from './views/TestRunner';

function getViewFromHash(): View {
  const hash = window.location.hash.slice(1);
  if (['schema', 'registry', 'data', 'live', 'api', 'tests'].includes(hash)) return hash as View;
  return 'schema';
}

export function App() {
  const [view, setView] = useState<View>(getViewFromHash);
  const [tenant, setTenant] = useState<string | null>(null);

  const navigate = useCallback((v: View) => {
    setView(v);
    window.location.hash = v;
  }, []);

  useEffect(() => {
    const onHash = () => setView(getViewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const renderView = () => {
    if (view === 'live') return <LiveLog />;
    if (view === 'api') return <ApiTester cloudId={tenant} />;
    if (!tenant) return <div className="empty">Select a tenant from the sidebar</div>;

    if (view === 'tests') return <TestRunner cloudId={tenant} />;

    switch (view) {
      case 'schema': return <SchemaExplorer cloudId={tenant} />;
      case 'registry': return <RegistryView cloudId={tenant} />;
      case 'data': return <DataBrowser cloudId={tenant} />;
    }
  };

  return (
    <Layout
      currentView={view}
      selectedTenant={tenant}
      onSelectTenant={setTenant}
      onNavigate={navigate}
    >
      {renderView()}
    </Layout>
  );
}
