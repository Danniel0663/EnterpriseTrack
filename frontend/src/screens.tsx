import { ArrowRight, Bell, CalendarDays, CircleCheck, ClipboardList, Factory, Plus, Search, Timer } from 'lucide-react';
import { useState } from 'react';
import { areaLabels, dateLabel, number, statusLabels, useData } from './api';
import type { AlertRecord, Order, Overview, Stock } from './api';
import { AlertList, DataState, OrderTable, Pager, Progress, StockTable } from './components';

interface ScreenProps { revision: number; retry: () => void; today?: string }
const pageSize = 20;

export function Dashboard({ overview, onCreate }: { overview: Overview; onCreate: () => void }) {
  const cards = [
    { label: 'Órdenes totales', value: overview.total, hint: 'Órdenes registradas', icon: ClipboardList, className: 'indigo', href: '#/ordenes' },
    { label: 'En ejecución', value: overview.active, hint: 'Órdenes activas', icon: Timer, className: 'blue', href: '#/ordenes?estado=in_progress' },
    { label: 'Completadas', value: overview.completed, hint: 'Órdenes al 100%', icon: CircleCheck, className: 'mint', href: '#/ordenes?estado=completed' },
    { label: 'Alertas activas', value: overview.alerts, hint: 'Requieren atención', icon: Bell, className: 'amber', href: '#/alertas' },
  ];
  return <>
    <div className="page-title">
      <div><h1>Resumen de operaciones</h1><p>Monitorea las órdenes, el avance por área y las alertas de la planta.</p></div>
      <div className="title-actions"><span className="date-label"><CalendarDays size={17} />{dateLabel(overview.today, true)}</span>
        <button className="button primary" onClick={onCreate}><Plus size={18} />Nueva orden</button></div>
    </div>
    <section className="metrics" aria-label="Indicadores de operaciones">{cards.map(card =>
      <a className="metric-card surface" href={card.href} key={card.label}>
        <div className="metric-top"><span className={'metric-icon ' + card.className}><card.icon size={18} /></span>
          <ArrowRight className="metric-arrow" size={17} /></div>
        <span className="metric-label">{card.label}</span><strong>{number.format(card.value)}</strong><small>{card.hint}</small>
      </a>)}
    </section>
    <div className="overview-panels">
      <section className="surface">
        <div className="panel-top"><div><h2>Avance por área</h2><p>Promedio de avance de las órdenes de cada área</p></div><Factory size={19} className="muted" /></div>
        <ul className="area-list">{Object.entries(areaLabels).map(([area, label]) => {
          const summary = overview.areas.find(entry => entry.area === area);
          return <li key={area}><div><a className="row-title" href={'#/ordenes?area=' + area}>{label}</a>
            <small>{summary?.total ?? 0} órdenes</small></div><Progress value={summary?.progress ?? 0} /></li>;
        })}</ul>
      </section>
      <section className="surface">
        <div className="panel-top"><div><h2>Alertas operativas</h2><p>Bloqueos, vencimientos y reposición</p></div>
          <a className="text-button" href="#/alertas">Ver todas <ArrowRight size={15} /></a></div>
        <AlertList alerts={overview.recent_alerts} />
      </section>
    </div>
    <section className="surface">
      <div className="panel-top"><div><h2>Órdenes por vencimiento</h2><p>Compromisos con fecha más próxima y órdenes vencidas</p></div>
        <a className="text-button" href="#/ordenes">Ver órdenes <ArrowRight size={15} /></a></div>
      <OrderTable orders={overview.recent_orders} today={overview.today} />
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
