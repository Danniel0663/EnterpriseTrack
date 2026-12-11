import { PlantGlyph } from './glyphs';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useData } from './api';
import type { Overview } from './api';
import { DataState } from './components';
import { NewOrder, NewStock, OrderPanel, StockPanel } from './operations';
import { Alerts, Dashboard, Inventory, Orders } from './screens';
import './styles.css';

const publicDemo = import.meta.env.VITE_PUBLIC_DEMO === '1';

const links = [
  { page: 'resumen', label: 'Resumen', icon: 'floor' as const },
  { page: 'ordenes', label: 'Órdenes de trabajo', icon: 'orders' as const },
  { page: 'inventario', label: 'Inventario', icon: 'stock' as const },
  { page: 'alertas', label: 'Alertas', icon: 'alerts' as const },
];

function App() {
  const [location, setLocation] = useState(window.location.hash.slice(1));
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<'order' | 'stock' | null>(null);
  const [notice, setNotice] = useState('');
  const overview = useData<Overview>('/overview', revision);

  useEffect(() => {
    const update = () => { setLocation(window.location.hash.slice(1)); setDialog(null); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  const [path, query] = location.split('?');
  const [, section, id] = path.split('/');
  const page = links.some(link => link.page === section) ? section : 'resumen';
  const detailId = /^[1-9][0-9]*$/.test(id ?? '') ? Number(id) : 0;
  const params = new URLSearchParams(query);
  const retry = () => setRevision(value => value + 1);
  const changed = (message: string) => { setNotice(message); retry(); };
  const created = (id: number, kind: 'order' | 'stock') => {
    setDialog(null);
    changed(kind === 'order' ? 'Orden creada.' : 'Material creado.');
    window.location.hash = (kind === 'order' ? '/ordenes/' : '/inventario/') + id;
  };

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#/resumen"><span className="brand-icon"><PlantGlyph name="brand" size={25} /></span>
        <span>EnterpriseTrack<small>Control de operaciones</small></span></a>
      <nav aria-label="Navegación principal">{links.map(link => <a key={link.page} href={'#/' + link.page}
        aria-current={page === link.page ? 'page' : undefined}><PlantGlyph name={link.icon} size={19} /><span>{link.label}</span>
        {link.page === 'alertas' && Boolean(overview.data?.alerts) && <span className="nav-count">{overview.data?.alerts}</span>}
      </a>)}</nav>
      <a className="sidebar-api" href={publicDemo ? 'https://github.com/Danniel0663/EnterpriseTrack#readme' : '/api/docs'}>{publicDemo ? 'Proyecto y API' : 'Documentación de la API'} <span aria-hidden="true">↗</span></a>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <span>Operaciones industriales</span>
        <span className="system-state"><i className={overview.error ? 'offline' : ''} />
          {overview.error ? 'Conexión interrumpida' : overview.loading ? 'Sincronizando' : 'Sistema operativo'}</span>
      </header>
      <main className="main">
        {publicDemo && <div className="notice"><span>Demo pública con datos de ejemplo. Tus cambios se guardan en este navegador.</span>
          <button onClick={async () => { (await import('./public-demo')).resetPublicDemo(); window.location.reload(); }}>Reiniciar demo</button></div>}
        {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Descartar aviso">×</button></div>}
        {page === 'resumen' && (overview.data
          ? <Dashboard overview={overview.data} onCreate={() => setDialog('order')} />
          : <DataState {...overview} retry={retry} />)}
        {page === 'ordenes' && <Orders key={query ?? ''} revision={revision} retry={retry} today={overview.data?.today}
          initialStatus={params.get('estado') ?? ''} initialArea={params.get('area') ?? ''} onCreate={() => setDialog('order')} />}
        {page === 'inventario' && <Inventory revision={revision} retry={retry} onCreate={() => setDialog('stock')} />}
        {page === 'alertas' && <Alerts revision={revision} retry={retry} />}
      </main>
    </div>
    {page === 'ordenes' && detailId > 0 && !dialog && <OrderPanel key={detailId} id={detailId} revision={revision}
      retry={retry} changed={changed} close={() => { window.location.hash = '/ordenes'; }} />}
    {page === 'inventario' && detailId > 0 && !dialog && <StockPanel key={detailId} id={detailId} revision={revision}
      retry={retry} changed={changed} close={() => { window.location.hash = '/inventario'; }} />}
    {dialog === 'order' && <NewOrder close={() => setDialog(null)} created={id => created(id, 'order')} today={overview.data?.today} />}
    {dialog === 'stock' && <NewStock close={() => setDialog(null)} created={id => created(id, 'stock')} />}
  </div>;
}

const target = document.getElementById('root');
if (target) createRoot(target).render(<App />);
