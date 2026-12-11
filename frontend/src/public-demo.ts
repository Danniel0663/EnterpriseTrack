import type { AlertRecord, Area, Movement, Order, OrderDetail, StockDetail } from './api';

const key = 'enterprise-track:demo:v1';
const areas: Area[] = ['production','assembly','quality','maintenance'];
const transitions: Record<Order['status'], Order['status'][]> = {
  planned: ['in_progress'], in_progress: ['in_progress','blocked','completed'],
  blocked: ['blocked','in_progress'], completed: [],
};
type DemoOrder = OrderDetail & { request_id?: string };
type DemoMove = Movement & { request_id?: string };
type DemoStock = StockDetail & { movements: DemoMove[] };
type State = { orders: DemoOrder[]; stock: DemoStock[] };
type Fixture = { orders: (Omit<Order,'due_on'> & { offset: number })[]; stock: Omit<DemoStock, 'movements'>[] };

let statePromise: Promise<State> | undefined;
const localDate = (offset = 0) => new Date(Date.now() - 5 * 3600000 + offset * 86400000).toISOString().slice(0,10);
const now = () => new Date().toISOString();
const nextId = (rows: { id: number }[], initial = 1) => Math.max(initial - 1,...rows.map(row => row.id)) + 1;

function persist(state: State) {
  try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* Browsers may disable local storage. */ }
  return state;
}
async function load(): Promise<State> {
  try {
    const previous = localStorage.getItem(key);
    if (previous) {
      const stored: State = JSON.parse(previous);
      if (Array.isArray(stored.orders) && Array.isArray(stored.stock)) return stored;
    }
  } catch { /* Rebuild this isolated demo if the saved snapshot is unavailable. */ }
  const response = await fetch(new URL('seed.json', document.baseURI));
  if (!response.ok) throw Error('No se pudieron cargar los datos de ejemplo.');
  const seed: Fixture = await response.json();
  return persist({
    orders: seed.orders.map(({ offset, ...order }) => ({
      ...order, due_on: localDate(offset), movements: [],
      events: [{ id: order.id, status: order.status, progress: order.progress, note: 'Estado inicial de demostración.', created_at: now() }],
    })),
    stock: seed.stock.map(item => ({...item, movements: item.on_hand ? [{
      id: item.id,item_id:item.id,order_id:null,kind:'receipt',quantity:item.on_hand,balance_after:item.on_hand,note:'Saldo inicial de la demostración.',created_at:now(),
    }] : [] })),
  });
}

export function resetPublicDemo() {
  localStorage.removeItem(key);
  location.href = location.pathname;
}

function alerts(state: State): AlertRecord[] {
  const result: AlertRecord[] = [];
  const today = localDate();
  for (const order of state.orders) {
    if (order.status === 'blocked') result.push({kind:'blocked_order',entity:'order',entity_id:order.id,title:order.title,severity:'critical',detail:'La orden está bloqueada.'});
    if (order.status !== 'completed' && order.due_on < today) result.push({kind:'overdue_order',entity:'order',entity_id:order.id,title:order.title,severity:'warning',detail:'La fecha de entrega ya pasó.'});
  }
  for (const item of state.stock) if (item.on_hand <= item.reorder_point) result.push({
    kind:'low_stock',entity:'item',entity_id:item.id,title:item.name,severity:item.on_hand ? 'warning' : 'critical',
    detail:`Existencias: ${item.on_hand} ${item.unit} · punto de reposición: ${item.reorder_point}`,
  });
  return result.sort((a,b)=>Number(b.severity==='critical')-Number(a.severity==='critical')||a.kind.localeCompare(b.kind)||a.entity_id-b.entity_id);
}

export async function demoRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const state = await (statePromise ??= load().catch(error => { statePromise = undefined; throw error; }));
  const { pathname, searchParams } = new URL(path, 'https://demo.invalid');
  const [,resource,id,action] = pathname.split('/');
  const method = options.method ?? 'GET';
  const query = (searchParams.get('q') ?? '').trim().toLocaleLowerCase();
  const offset = Math.max(0, Number(searchParams.get('offset') ?? 0));
  const limit = Math.max(1, Number(searchParams.get('limit') ?? 50));
  const page = <R>(items:R[]) => items.slice(offset,offset+limit);
  const input = typeof options.body === 'string' ? JSON.parse(options.body) : {};
  const order = state.orders.find(row=>row.id===Number(id));
  const item = state.stock.find(row=>row.id===Number(id));
  const ordered = [...state.orders].sort((a,b)=>Number(a.status==='completed')-Number(b.status==='completed')||a.due_on.localeCompare(b.due_on)||a.id-b.id);
  let result: unknown;
  switch(resource){
    case 'overview': {
      const flags=alerts(state);
      result={
        today:localDate(),total:ordered.length,active:ordered.filter(row=>row.status==='in_progress').length,
        completed:ordered.filter(row=>row.status==='completed').length,alerts:flags.length,recent_orders:ordered.slice(0,5),recent_alerts:flags.slice(0,4),
        areas:areas.map(area=>{const rows=ordered.filter(row=>row.area===area);return {area,total:rows.length,progress:rows.length?Math.round(rows.reduce((n,row)=>n+row.progress,0)/rows.length):0};}),
      };break;
    }
    case 'alerts': result=page(alerts(state));break;
    case 'orders':
      if(!id&&method==='GET') {
        result=page(ordered.filter(row=>(!searchParams.get('status')||row.status===searchParams.get('status'))&&
          (!searchParams.get('area')||row.area===searchParams.get('area'))&&`${row.title} ${row.assignee} OT-${row.id}`.toLocaleLowerCase().includes(query)));
      } else if(!id&&method==='POST'){
        const previous=ordered.find(row=>row.request_id===input.request_id);
        if(previous){result=previous;break;}
        const {title,area,assignee,due_on,priority,request_id}=input;
        if(!title?.trim()||!assignee?.trim()||!areas.includes(area)||!['normal','high','critical'].includes(priority)||!/^\d{4}-\d{2}-\d{2}$/.test(due_on))throw Error('Revisa los datos de la orden.');
        const id=nextId(ordered,1001);
        const created: DemoOrder={id,title,area,assignee,due_on,priority,request_id,status:'planned',progress:0,version:1,movements:[],
          events:[{id:1,status:'planned',progress:0,note:'Orden creada.',created_at:now()}]};
        state.orders.push(created);persist(state);result=created;
      } else if(order&&method==='PATCH'){
        const {status,progress,version,note}=input as Pick<Order,'status'|'progress'|'version'>&{note:string};
        if(version!==order.version)throw Error('La orden cambió. Actualiza la vista antes de guardar.');
        if(!transitions[order.status].includes(status)||!Number.isInteger(progress)||progress<order.progress||progress>100||
          (status==='completed')!==(progress===100)||(status==='blocked'&&(progress!==order.progress||!note))||
          (status===order.status&&progress===order.progress&&!note))throw Error('Revisa la transición, el avance y la nota.');
        order.status=status;order.progress=progress;order.version++;
        order.events.unshift({id:nextId(order.events),status,progress,note,created_at:now()});persist(state);result=order;
      } else if(order&&method==='GET') {
        result={...order,movements:state.stock.flatMap(row=>row.movements.filter(move=>move.order_id===order.id).map(move=>({...move,item_name:row.name,unit:row.unit})))};
      } else throw Error('La orden no existe.');
      break;
    case 'inventory':
      if(!id&&method==='GET'){
        result=page([...state.stock].sort((a,b)=>a.sku.localeCompare(b.sku)).filter(row=>
          (searchParams.get('low_only')!=='true'||row.on_hand<=row.reorder_point)&&`${row.sku} ${row.name}`.toLocaleLowerCase().includes(query)));
      } else if(!id&&method==='POST'){
        const {sku,name,unit,reorder_point}=input;
        if(!sku?.trim()||!name?.trim()||!unit?.trim()||!Number.isInteger(reorder_point)||reorder_point<0)throw Error('Revisa los datos del material.');
        if(state.stock.some(row=>row.sku===sku))throw Error('Ya existe un material con ese código.');
        const created={id:nextId(state.stock),sku,name,unit,reorder_point,on_hand:0,movements:[]};
        state.stock.push(created);persist(state);result=created;
      } else if(item&&method==='GET')result=item;
      else if(item&&action==='movements'&&method==='POST'){
        const {kind,quantity,note,order_id,request_id}=input;
        const all=state.stock.flatMap(row=>row.movements);
        const prior=all.find(row=>row.request_id===request_id);
        if(prior){result=prior;break;}
        if(!['receipt','issue'].includes(kind)||!Number.isInteger(quantity)||quantity<=0)throw Error('La cantidad debe ser un entero positivo.');
        if(order_id!=null&&(kind!=='issue'||!state.orders.some(row=>row.id===Number(order_id)&&row.status==='in_progress')))throw Error('La salida requiere una orden en ejecución.');
        const remaining=item.on_hand+(kind==='receipt'?quantity:-quantity);
        if(remaining<0||remaining>1e9)throw Error('El movimiento supera el saldo o la capacidad del inventario.');
        const move={id:nextId(all),item_id:item.id,order_id:order_id??null,kind,quantity,balance_after:remaining,note,created_at:now(),request_id};
        item.on_hand=remaining;item.movements.unshift(move);persist(state);result=move;
      }else throw Error('El material no existe.');
      break;
    default: throw Error('Acción no disponible en la demo.');
  }
  return result as T;
}
