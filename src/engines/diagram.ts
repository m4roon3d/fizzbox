// Text-to-diagram with Mermaid (MIT), rendered locally. Labels are plain SVG text (no HTML), so the
// SVG and PNG exports look the same everywhere.

export const DIAGRAM_TEMPLATES: Array<{ id: string; label: string; code: string }> = [
  {
    id: 'flowchart',
    label: 'Flowchart',
    code: `flowchart TD
    A[Order placed] --> B{In stock?}
    B -- Yes --> C[Pick and pack]
    B -- No --> D[Back-order]
    C --> E[Ship]
    D --> E
    E --> F((Delivered))`
  },
  {
    id: 'sequence',
    label: 'Sequence',
    code: `sequenceDiagram
    participant App
    participant API
    participant DB
    App->>API: POST /orders
    API->>DB: insert order
    DB-->>API: order id
    API-->>App: 201 Created`
  },
  {
    id: 'er',
    label: 'Database (ER)',
    code: `erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ ORDER_LINE : contains
    PRODUCT ||--o{ ORDER_LINE : "appears in"
    CUSTOMER {
      int id
      string name
    }
    ORDER {
      int id
      date placed_on
    }`
  },
  {
    id: 'pipeline',
    label: 'Data pipeline',
    code: `flowchart LR
    S1[(ERP)] --> L[Land in raw]
    S2[(WMS)] --> L
    S3[/EDI 214 files/] --> L
    L --> C[Clean and conform]
    C --> W[(Warehouse)]
    W --> R[Dashboards]
    W --> M[ML features]`
  },
  {
    id: 'class',
    label: 'Class',
    code: `classDiagram
    class Shipment {
      +String id
      +Date eta
      +track()
    }
    class Carrier {
      +String scac
    }
    Shipment --> Carrier : moved by`
  },
  {
    id: 'state',
    label: 'State',
    code: `stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted
    Submitted --> Approved
    Submitted --> Rejected
    Rejected --> Draft
    Approved --> [*]`
  },
  {
    id: 'gantt',
    label: 'Gantt',
    code: `gantt
    title Launch plan
    dateFormat YYYY-MM-DD
    section Build
    Design      :a1, 2027-01-04, 7d
    Develop     :a2, after a1, 14d
    section Release
    Test        :after a2, 5d
    Launch      :milestone, 2027-02-01, 0d`
  },
  {
    id: 'pie',
    label: 'Pie',
    code: `pie title Freight spend by mode
    "Road" : 52
    "Rail" : 18
    "Sea" : 21
    "Air" : 9`
  },
  {
    id: 'mindmap',
    label: 'Mind map',
    code: `mindmap
  root((fizzbox.))
    Data
      SQL on files
      Parquet
    Images
      HEIC to JPG
      Background remover
    India
      UPI QR
      GST`
  },
  {
    id: 'timeline',
    label: 'Timeline',
    code: `timeline
    title Project history
    2024 : Idea
    2025 : First release
    2026 : Android app : 500+ tools`
  }
];

export type DiagramTheme = 'fizzbox' | 'default' | 'neutral' | 'forest' | 'dark';

let mermaidPromise: Promise<typeof import('mermaid').default> | null = null;
let lastTheme = '';
let counter = 0;

async function getMermaid(theme: DiagramTheme) {
  if (!mermaidPromise) mermaidPromise = import('mermaid').then((m) => m.default);
  const mermaid = await mermaidPromise;
  if (lastTheme !== theme) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      htmlLabels: false,
      flowchart: { htmlLabels: false, curve: 'basis' },
      fontFamily: 'Inter, system-ui, sans-serif',
      theme: theme === 'fizzbox' ? 'base' : theme,
      themeVariables:
        theme === 'fizzbox'
          ? {
              primaryColor: '#fff4cc',
              primaryBorderColor: '#1a1a1f',
              primaryTextColor: '#1a1a1f',
              secondaryColor: '#dff7ec',
              tertiaryColor: '#efeaff',
              lineColor: '#1a1a1f',
              fontSize: '15px'
            }
          : undefined
    } as never);
    lastTheme = theme;
  }
  return mermaid;
}

export async function renderDiagram(code: string, theme: DiagramTheme): Promise<string> {
  const mermaid = await getMermaid(theme);
  const id = `fz-diagram-${++counter}`;
  try {
    const { svg } = await mermaid.render(id, code);
    return svg;
  } finally {
    document.getElementById(id)?.remove();
    document.getElementById(`d${id}`)?.remove();
  }
}

/** Draws an SVG string onto a canvas at the given scale and returns a PNG blob. */
export async function svgToPng(svg: string, scale = 2, background: string | null = '#ffffff'): Promise<Blob> {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const el = doc.documentElement;
  const vb = el.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
  const width = vb?.[2] || parseFloat(el.getAttribute('width') || '800') || 800;
  const height = vb?.[3] || parseFloat(el.getAttribute('height') || '600') || 600;
  el.setAttribute('width', String(width));
  el.setAttribute('height', String(height));
  el.removeAttribute('style');
  const xml = new XMLSerializer().serializeToString(el);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not draw the diagram'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const ctx = canvas.getContext('2d')!;
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the PNG'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}
