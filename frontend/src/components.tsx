import { ArrowDownLeft, ArrowUpRight, X } from 'lucide-react';
import { PlantGlyph } from './glyphs';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { alertLabels, areaLabels, dateLabel, number, priorityLabels, statusLabels } from './api';
import type { AlertRecord, Movement, Order, Stock } from './api';

export const orderRef = (id: number) => 'OT-' + id;
export const alertHref = (alert: AlertRecord) =>
  alert.entity === 'order' ? '#/ordenes/' + alert.entity_id : '#/inventario/' + alert.entity_id;

export function StatusBadge({ order }: { order: Order }) {
  return <span className={'chip chip-' + order.status}><i />{statusLabels[order.status]}</span>;
}

export function PriorityBadge({ order }: { order: Order }) {
  return <span className={'priority priority-' + order.priority}>{priorityLabels[order.priority]}</span>;
}

export function Progress({ value, tone = 'normal' }: { value: number; tone?: string }) {
  return <div className={'progress progress-' + tone}>
    <div className="progress-track" role="progressbar" aria-label="Avance" aria-valuemin={0}
      aria-valuemax={100} aria-valuenow={value}>
      <div style={{ width: value + '%' }} />
    </div>
    <span>{value}%</span>
  </div>;
}

export function OrderTable({ orders, today }: { orders: Order[]; today?: string }) {
  if (!orders.length) return <Blank icon={<PlantGlyph name="orders" />} title="Sin órdenes en esta vista" />;
  return <div className="table-scroll"><table className="data-table">
    <thead><tr><th>Orden de trabajo</th><th>Área</th><th>Estado</th><th>Avance</th><th>Vencimiento</th><th>Prioridad</th></tr></thead>
    <tbody>{orders.map(order => <tr key={order.id}>
      <td><a className="row-title" href={'#/ordenes/' + order.id}>{order.title}</a>
        <span className="row-subtitle">{orderRef(order.id)} · {order.assignee}</span></td>
      <td>{areaLabels[order.area]}</td>
      <td><StatusBadge order={order} /></td>
      <td><Progress value={order.progress} tone={order.status} /></td>
      <td className={today && order.due_on < today && order.status !== 'completed' ? 'overdue' : ''}>{dateLabel(order.due_on)}</td>
      <td><PriorityBadge order={order} /></td>
    </tr>)}</tbody>
  </table></div>;
}

export function StockTable({ items }: { items: Stock[] }) {
  if (!items.length) return <Blank icon={<PlantGlyph name="stock" />} title="Sin materiales en esta vista" />;
  return <div className="table-scroll"><table className="data-table">
    <thead><tr><th>Material</th><th>Existencias</th><th>Punto de reposición</th><th>Estado</th></tr></thead>
    <tbody>{items.map(item => <tr key={item.id}>
      <td><a className="row-title" href={'#/inventario/' + item.id}>{item.name}</a><span className="row-subtitle">{item.sku}</span></td>
      <td className="tabular">{number.format(item.on_hand)} {item.unit}</td>
      <td className="tabular">{number.format(item.reorder_point)} {item.unit}</td>
      <td><span className={'chip ' + (!item.on_hand ? 'chip-blocked' : item.on_hand <= item.reorder_point ? 'chip-warning' : 'chip-completed')}>
        <i />{!item.on_hand ? 'Agotado' : item.on_hand <= item.reorder_point ? 'Reponer' : 'Disponible'}
      </span></td>
    </tr>)}</tbody>
  </table></div>;
}

export function AlertList({ alerts }: { alerts: AlertRecord[] }) {
  if (!alerts.length) return <Blank icon={<PlantGlyph name="blocked" />} title="Sin alertas activas" />;
  return <ul className="alert-list">{alerts.map(alert => <li key={alert.kind + alert.entity_id}>
    <a href={alertHref(alert)} className="alert-row">
      <span className={'alert-icon alert-' + alert.severity}>{alert.kind === 'low_stock' ? <PlantGlyph name="stock" /> :
        alert.kind === 'overdue_order' ? <PlantGlyph name="overdue" /> : <PlantGlyph name="blocked" />}</span>
      <span className="alert-content"><strong>{alert.title}</strong><small>{alertLabels[alert.kind]} · {alert.detail}</small></span>
      <ArrowUpRight className="alert-arrow" />
    </a>
  </li>)}</ul>;
}

export function MovementList({ movements, unit }: { movements: (Movement & { item_name?: string; unit?: string })[]; unit?: string }) {
  if (!movements.length) return <p className="muted">Aún no hay movimientos.</p>;
  return <ul className="timeline">{movements.map(move => <li key={move.id}>
    <span className={'movement-icon move-' + move.kind}>{move.kind === 'receipt' ? <ArrowDownLeft /> : <ArrowUpRight />}</span>
    <div><strong>{move.item_name ?? (move.kind === 'receipt' ? 'Entrada' : 'Salida')} · {number.format(move.quantity)} {move.unit ?? unit}</strong>
      <small>{dateLabel(move.created_at, true)}{move.order_id ? ' · ' + orderRef(move.order_id) : ''}</small>
      {move.note && <p>{move.note}</p>}
    </div>
  </li>)}</ul>;
}

export function Blank({ icon, title }: { icon: ReactNode; title: string }) {
  return <div className="blank">{icon}<p>{title}</p></div>;
}

export function DataState({ loading, error, retry }: { loading: boolean; error: string | null; retry: () => void }) {
  if (loading) return <p className="loading" role="status">Cargando datos…</p>;
  if (!error) return null;
  return <div className="error-panel" role="alert"><p>{error}</p><button className="button secondary" onClick={retry}>Reintentar</button></div>;
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const target = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = target.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={target} className="dialog" aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X size={21} /></button></header>
    {children}
  </dialog>;
}

export function Pager({ page, hasNext, setPage }: { page: number; hasNext: boolean; setPage: (page: number) => void }) {
  if (!page && !hasNext) return null;
  return <div className="pager" aria-label="Paginación">
    <button className="button secondary" disabled={!page} onClick={() => setPage(page - 1)}>Anterior</button>
    <span>Página {page + 1}</span>
    <button className="button secondary" disabled={!hasNext} onClick={() => setPage(page + 1)}>Siguiente</button>
  </div>;
}
