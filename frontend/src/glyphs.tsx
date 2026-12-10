type Glyph = 'brand' | 'floor' | 'orders' | 'stock' | 'alerts' | 'overdue' | 'blocked';

const outlines: Record<Glyph, string> = {
  brand: 'M3 18h18M5 18V9l5-4v13m0-5 5-4v9m0-3 4-3v6M6 21h12',
  floor: 'M3 5h18v14H3zM3 11h7m4 0h7M10 5v14m4-8v8',
  orders: 'M4 7h16v11H4zM8 7V4h8v3m-9 5h6m-6 3h9M19 18v2H5v-2',
  stock: 'M3 6h8v6H3zm10 0h8v6h-8zM3 15h18v4H3zm6 0v4m6-4v4',
  alerts: 'M5 16V9l4-4h6l4 4v7M3 17h18M9 20h6m-3-11v4',
  overdue: 'M4 5h16v14H4zm0 4h16M9 14h3l2-3 2 4h3',
  blocked: 'M5 7l7-4 7 4v10l-7 4-7-4zM9 12h6',
};

export function PlantGlyph({ name, size = 19 }: { name: Glyph; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={outlines[name]} />
  </svg>;
}
