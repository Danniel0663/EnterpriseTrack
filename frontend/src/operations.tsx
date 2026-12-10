import { ArrowRight, ChevronDown, Clock3 } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { areaLabels, dateLabel, number, priorityLabels, request, statusLabels, useData } from './api';
import type { Movement, Order, OrderDetail, Status, Stock, StockDetail } from './api';
import { DataState, Dialog, MovementList, orderRef, PriorityBadge, Progress, StatusBadge } from './components';

interface ActionFormProps {
  children: ReactNode; submit: (data: FormData) => Promise<void>; label: string; cancel?: () => void;
}

function ActionForm({ children, submit, label, cancel }: ActionFormProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    try { await submit(new FormData(event.currentTarget)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'No se pudo guardar.'); }
    finally { setPending(false); }
  }
  return <form className="action-form" onSubmit={handle}>
    <fieldset disabled={pending}>{children}</fieldset>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="form-actions">
      {cancel && <button type="button" className="button secondary" onClick={cancel}>Cancelar</button>}
      <button type="submit" className="button primary" disabled={pending}>{pending ? 'Guardando…' : label}</button>
    </div>
  </form>;
}

const json = (method: string, body: object) => ({ method, body: JSON.stringify(body) });

export function NewOrder({ close, created, today }: { close: () => void; created: (id: number) => void; today?: string }) {
  const [requestId] = useState(() => crypto.randomUUID());
  return <Dialog title="Nueva orden de trabajo" onClose={close}>
    <ActionForm label="Crear orden" cancel={close} submit={async data => {
      const value = await request<Order>('/orders', json('POST', { ...Object.fromEntries(data), request_id: requestId }));
      created(value.id);
    }}>
      <label className="field">Título de la orden<input name="title" minLength={3} maxLength={100} required autoFocus placeholder="Ej. Ensamble de módulo hidráulico" /></label>
      <div className="form-grid">
        <label className="field">Área<select name="area">{Object.entries(areaLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
        <label className="field">Prioridad<select name="priority">{Object.entries(priorityLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
        <label className="field">Responsable<input name="assignee" minLength={2} maxLength={80} required placeholder="Equipo o responsable" /></label>
        <label className="field">Fecha de vencimiento<input name="due_on" type="date" required defaultValue={today} /></label>
      </div>
    </ActionForm>
  </Dialog>;
}

export function NewStock({ close, created }: { close: () => void; created: (id: number) => void }) {
  return <Dialog title="Nuevo material" onClose={close}>
    <ActionForm label="Crear material" cancel={close} submit={async data => {
      const value = await request<Stock>('/inventory', json('POST', {
        ...Object.fromEntries(data), sku: String(data.get('sku')).trim().toUpperCase(),
        reorder_point: Number(data.get('reorder_point')),
      }));
      created(value.id);
    }}>
      <label className="field">Nombre del material<input name="name" required minLength={2} maxLength={100} autoFocus /></label>
      <div className="form-grid">
        <label className="field">Código<input name="sku" required minLength={2} maxLength={30} pattern={'[A-Za-z0-9][A-Za-z0-9\\-]{1,29}'} placeholder="Ej. MAT-009" /></label>
        <label className="field">Unidad<input name="unit" required maxLength={20} defaultValue="unid." /></label>
        <label className="field">Punto de reposición<input name="reorder_point" required type="number" min="0" max="1000000000" defaultValue="10" /></label>
      </div>
      <p className="muted form-note">El saldo inicial es cero. Podrás agregar existencias mediante una entrada.</p>
    </ActionForm>
  </Dialog>;
}

const choices: Record<Status, Status[]> = {
  planned: ['in_progress'], in_progress: ['in_progress', 'blocked', 'completed'],
  blocked: ['in_progress', 'blocked'], completed: [],
};

function RecordProgress({ order, changed }: { order: Order; changed: (message: string) => void }) {
  const [status, setStatus] = useState<Status>('in_progress');
  const [progress, setProgress] = useState(order.progress);
  const frozen = status !== 'in_progress';
  return <ActionForm label="Guardar avance" submit={async data => {
    await request<Order>('/orders/' + order.id, json('PATCH', {
      version: order.version, status, progress: status === 'completed' ? 100 : status === 'blocked' ? order.progress : progress,
      note: data.get('note'),
    }));
    changed('Avance guardado.');
  }}>
    <div className="form-grid">
      <label className="field">Estado<select aria-label="Estado" value={status} onChange={event => setStatus(event.target.value as Status)}>
        {choices[order.status].map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}
      </select></label>
      <label className="field">Avance (%)<input type="number" min={order.progress} max={status === 'completed' ? 100 : 99}
        required readOnly={frozen} value={status === 'completed' ? 100 : status === 'blocked' ? order.progress : progress}
        onChange={event => setProgress(Number(event.target.value))} /></label>
    </div>
    <label className="field">{status === 'blocked' ? 'Motivo del bloqueo' : 'Nota'}
      <textarea name="note" rows={2} maxLength={300} required={status === 'blocked'} /></label>
  </ActionForm>;
}

interface DetailProps { id: number; revision: number; close: () => void; retry: () => void; changed: (message: string) => void }

export function OrderPanel({ id, revision, close, retry, changed }: DetailProps) {
  const result = useData<OrderDetail>('/orders/' + id, revision);
  const order = result.data;
  return <Dialog title={orderRef(id)} onClose={close}>
    <DataState {...result} retry={retry} />
    {order && <div className="detail-body">
      <div className="detail-title"><h3>{order.title}</h3><div><StatusBadge order={order} /> <PriorityBadge order={order} /></div></div>
      <dl className="detail-meta"><div><dt>Área</dt><dd>{areaLabels[order.area]}</dd></div>
        <div><dt>Responsable</dt><dd>{order.assignee}</dd></div><div><dt>Vencimiento</dt><dd>{dateLabel(order.due_on, true)}</dd></div></dl>
      <Progress value={order.progress} tone={order.status} />
      {order.status !== 'completed' && <div className="detail-section"><h3>Registrar avance</h3>
        <RecordProgress key={order.version} order={order} changed={changed} /></div>}
      <div className="detail-section"><h3>Historial de la orden</h3>
        <ul className="timeline">{order.events.map(event => <li key={event.id}><span className="movement-icon"><Clock3 /></span>
          <div><strong>{statusLabels[event.status]} · {event.progress}%</strong>
            <small>{dateLabel(event.created_at, true)}</small>{event.note && <p>{event.note}</p>}</div>
        </li>)}</ul>
      </div>
      <div className="detail-section"><h3>Materiales consumidos</h3><MovementList movements={order.movements} /></div>
    </div>}
  </Dialog>;
}

function StockMovement({ item, changed, revision }: { item: Stock; changed: (message: string) => void; revision: number }) {
  const [kind, setKind] = useState<Movement['kind']>('receipt');
  const [id] = useState(() => crypto.randomUUID());
  const active = useData<Order[]>('/orders?status=in_progress&limit=100', revision);
  return <ActionForm label="Registrar movimiento" submit={async data => {
    await request<Movement>('/inventory/' + item.id + '/movements', json('POST', {
      request_id: id, kind, quantity: Number(data.get('quantity')), note: data.get('note'),
      order_id: kind === 'issue' ? Number(data.get('order_id')) : null,
    }));
    changed('Movimiento registrado.');
  }}>
    <div className="form-grid">
      <label className="field">Tipo de movimiento<select value={kind} onChange={event => setKind(event.target.value as Movement['kind'])}>
        <option value="receipt">Entrada</option><option value="issue">Salida</option></select></label>
      <label className="field">Cantidad<input name="quantity" required type="number" min="1" max="1000000000" /></label>
    </div>
    {kind === 'issue' && <label className="field">ID de la orden en ejecución
      <input name="order_id" min="1" type="number" list="active-orders" placeholder="Ej. 1001" required />
      <datalist id="active-orders">{active.data?.map(order => <option key={order.id} value={order.id}>{order.title}</option>)}</datalist>
      <small className="muted">Usa el número de la orden, sin el prefijo OT.</small>
    </label>}
    <label className="field">Nota<textarea name="note" rows={2} maxLength={300} /></label>
  </ActionForm>;
}

export function StockPanel({ id, revision, close, retry, changed }: DetailProps) {
  const result = useData<StockDetail>('/inventory/' + id, revision);
  const item = result.data;
  return <Dialog title={item?.sku ?? 'Detalle de material'} onClose={close}>
    <DataState {...result} retry={retry} />
    {item && <div className="detail-body">
      <div className="detail-title"><h3>{item.name}</h3></div>
      <div className="stock-hero"><strong>{number.format(item.on_hand)} {item.unit}</strong><ArrowRight size={18} />
        <span>Reposición a {number.format(item.reorder_point)} {item.unit}</span></div>
      <details className="stock-move" open>
        <summary>Registrar movimiento <ChevronDown size={18} /></summary>
        <StockMovement key={revision} item={item} changed={changed} revision={revision} />
      </details>
      <div className="detail-section"><h3>Historial de movimientos</h3><MovementList movements={item.movements} unit={item.unit} /></div>
    </div>}
  </Dialog>;
}
