import { useEffect, useState } from 'react';

export type Area = 'production' | 'assembly' | 'quality' | 'maintenance';
export type Status = 'planned' | 'in_progress' | 'blocked' | 'completed';
export type Priority = 'normal' | 'high' | 'critical';

export interface Order {
  id: number; title: string; area: Area; assignee: string; due_on: string;
  priority: Priority; status: Status; progress: number; version: number;
}
export interface Movement {
  id: number; item_id: number; order_id: number | null; kind: 'receipt' | 'issue';
  quantity: number; balance_after: number; note: string; created_at: string;
}
export interface OrderDetail extends Order {
  events: { id: number; status: Status; progress: number; note: string; created_at: string }[];
  movements: (Movement & { item_name: string; unit: string })[];
}
export interface Stock {
  id: number; sku: string; name: string; unit: string; on_hand: number; reorder_point: number;
}
export interface StockDetail extends Stock { movements: Movement[] }
export interface AlertRecord {
  kind: 'low_stock' | 'blocked_order' | 'overdue_order'; entity: 'item' | 'order';
  entity_id: number; title: string; severity: 'critical' | 'warning'; detail: string;
}
export interface Overview {
  today: string; total: number; active: number; completed: number; alerts: number;
  areas: { area: Area; total: number; progress: number }[];
  recent_orders: Order[]; recent_alerts: AlertRecord[];
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (import.meta.env.VITE_PUBLIC_DEMO === '1') {
    return (await import('./public-demo')).demoRequest<T>(path, options);
  }
  const response = await fetch('/api/v1' + path, {
    ...options,
    headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const message = typeof body.detail === 'string' ? body.detail : 'No se pudo completar la solicitud. Revisa los datos.';
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

interface Result<T> { data: T | null; error: string | null; loading: boolean }
export function useData<T>(path: string, revision = 0): Result<T> {
  const [result, setResult] = useState<Result<T>>({ data: null, error: null, loading: true });
  useEffect(() => {
    const controller = new AbortController();
    setResult({ data: null, error: null, loading: true });
    request<T>(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ data, error: null, loading: false }); },
      error => {
        if (!controller.signal.aborted) setResult({ data: null, error: error.message, loading: false });
      },
    );
    return () => controller.abort();
  }, [path, revision]);
  return result;
}

export const areaLabels: Record<Area, string> = {
  production: 'Producción', assembly: 'Ensamble', quality: 'Calidad', maintenance: 'Mantenimiento',
};
export const statusLabels: Record<Status, string> = {
  planned: 'Planificada', in_progress: 'En ejecución', blocked: 'Bloqueada', completed: 'Completada',
};
export const priorityLabels: Record<Priority, string> = { normal: 'Normal', high: 'Alta', critical: 'Crítica' };
export const alertLabels: Record<AlertRecord['kind'], string> = {
  low_stock: 'Reposición', blocked_order: 'Orden bloqueada', overdue_order: 'Vencimiento',
};
export const number = new Intl.NumberFormat('es-CO');
export const dateLabel = (value: string, long = false) =>
  new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric',
    month: long ? 'long' : 'short', ...(long ? { year: 'numeric' } : {}) })
    .format(new Date(value.length === 10 ? value + 'T12:00:00-05:00' : value));
