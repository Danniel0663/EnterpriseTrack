import { ArrowRight, CalendarDays, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { areaLabels, dateLabel, number, statusLabels, useData } from './api';
import type { AlertRecord, Order, Overview, Stock } from './api';
import { AlertList, DataState, OrderTable, Pager, Progress, StockTable } from './components';

interface ScreenProps { revision: number; retry: () => void; today?: string }
const pageSize = 20;

export function Dashboard({ overview, onCreate }: { overview: Overview; onCreate: () => void }) {
  const indicators = [
    { label: 'En ejecución', value: overview.active, href: '#/ordenes?estado=in_progress' },
    { label: 'Completadas', value: overview.completed, href: '#/ordenes?estado=completed' },
    { label: 'Órdenes totales', value: overview.total, href: '#/ordenes' },
  ];
  return <>
    <div className="page-title dispatch-title">
      <div><h1>Resumen de operaciones</h1>
        <p className="date-label"><CalendarDays size={16} />{dateLabel(overview.today, true)}</p></div>
      <button className="button primary" onClick={onCreate}><Plus size={18} />Nueva orden</button>
    </div>
    <section className="dispatch-indicators" aria-label="Indicadores de operaciones">
      {indicators.map(item => <a href={item.href} key={item.label}>
        <span>{item.label}</span><strong>{number.format(item.value)}</strong>
        <ArrowRight size={16} aria-hidden="true" />
      </a>)}
      <a href="#/alertas" className="dispatch-warning"><span>Alertas activas</span>
        <strong>{number.format(overview.alerts)}</strong><ArrowRight size={16} aria-hidden="true" /></a>
    </section>
    <div className="dispatch-grid">
      <section className="surface dispatch-orders">
        <div className="panel-top"><div><h2>Órdenes por vencimiento</h2><p>Atiende primero las entregas próximas y las vencidas.</p></div>
          <a className="text-button" href="#/ordenes">Ver órdenes <ArrowRight size={15} /></a></div>
        <OrderTable orders={overview.recent_orders} today={overview.today} />
      </section>
      <aside className="surface dispatch-alerts">
        <div className="panel-top"><div><h2>Alertas operativas</h2><p>Bloqueos, vencimientos y reposición.</p></div></div>
        <AlertList alerts={overview.recent_alerts} />
        <a className="text-button dispatch-link" href="#/alertas">Ver todas <ArrowRight size={15} /></a>
      </aside>
    </div>
    <section className="surface dispatch-areas">
      <div className="panel-top"><div><h2>Avance por área</h2><p>Promedio de avance de las órdenes de cada área.</p></div></div>
      <ul className="area-list">{Object.entries(areaLabels).map(([area, label]) => {
        const summary = overview.areas.find(entry => entry.area === area);
        return <li key={area}><div><a className="row-title" href={'#/ordenes?area=' + area}>{label}</a>
          <small>{summary?.total ?? 0} órdenes</small></div><Progress value={summary?.progress ?? 0} /></li>;
      })}</ul>
    </section>
  </>;
}

function SearchField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <div className="search-field"><Search size={18} />
    <input value={value} onChange={event => onChange(event.target.value)} placeholder={label} aria-label={label} maxLength={100} /></div>;
}

export function Orders({ revision, retry, today, onCreate, initialStatus, initialArea }: ScreenProps &
  { onCreate: () => void; initialStatus: string; initialArea: string }) {
  const [status, setStatus] = useState(initialStatus);
  const [area, setArea] = useState(initialArea);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const query = new URLSearchParams({ q: search, limit: String(pageSize + 1), offset: String(page * pageSize) });
  if (status) query.set('status', status);
  if (area) query.set('area', area);
  const result = useData<Order[]>('/orders?' + query, revision);
  return <>
    <div className="page-title"><div><h1>Órdenes de trabajo</h1><p>Planifica actividades y consulta su estado, responsable y fecha de entrega.</p></div>
      <button className="button primary" onClick={onCreate}><Plus size={18} />Nueva orden</button></div>
    <section className="surface">
      <div className="filters">
        <SearchField value={search} onChange={value => { setSearch(value); setPage(0); }} label="Buscar orden o responsable" />
        <select aria-label="Filtrar por estado" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}>
          <option value="">Todos los estados</option>{Object.entries(statusLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <select aria-label="Filtrar por área" value={area} onChange={event => { setArea(event.target.value); setPage(0); }}>
          <option value="">Todas las áreas</option>{Object.entries(areaLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </div>
      <DataState {...result} retry={retry} />
      {result.data && <><OrderTable orders={result.data.slice(0, pageSize)} today={today} />
        <Pager page={page} hasNext={result.data.length > pageSize} setPage={setPage} /></>}
    </section>
  </>;
}

export function Inventory({ revision, retry, onCreate }: ScreenProps & { onCreate: () => void }) {
  const [search, setSearch] = useState('');
  const [low, setLow] = useState(false);
  const [page, setPage] = useState(0);
  const query = new URLSearchParams({ q: search, low_only: String(low), limit: String(pageSize + 1), offset: String(page * pageSize) });
  const result = useData<Stock[]>('/inventory?' + query, revision);
  return <>
    <div className="page-title"><div><h1>Inventario</h1><p>Consulta existencias y registra entradas o salidas de materiales.</p></div>
      <button className="button primary" onClick={onCreate}><Plus size={18} />Nuevo material</button></div>
    <section className="surface">
      <div className="filters"><SearchField value={search} onChange={value => { setSearch(value); setPage(0); }} label="Buscar material o código" />
        <label className="check-filter"><input type="checkbox" checked={low}
          onChange={event => { setLow(event.target.checked); setPage(0); }} />Solo por reponer</label></div>
      <DataState {...result} retry={retry} />
      {result.data && <><StockTable items={result.data.slice(0, pageSize)} />
        <Pager page={page} hasNext={result.data.length > pageSize} setPage={setPage} /></>}
    </section>
  </>;
}

export function Alerts({ revision, retry }: ScreenProps) {
  const [page, setPage] = useState(0);
  const result = useData<AlertRecord[]>('/alerts?limit=' + (pageSize + 1) + '&offset=' + (page * pageSize), revision);
  return <>
    <div className="page-title"><div><h1>Alertas</h1><p>Revisa las órdenes bloqueadas o vencidas y los materiales por reponer.</p></div></div>
    <section className="surface">
      <DataState {...result} retry={retry} />
      {result.data && <><AlertList alerts={result.data.slice(0, pageSize)} />
        <Pager page={page} hasNext={result.data.length > pageSize} setPage={setPage} /></>}
    </section>
  </>;
}
