import type { ToolDefinition } from '../../types/tool';

// M14.1: data, document, AI and India tools added in December 2026.
const loadUi = () => import('./batch-m14-1-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'sql-on-files',
    category: 'data',
    secondaryCategories: ['developer'],
    milestone: 'M14.1',
    accepts: {
      extensions: ['.csv', '.tsv', '.json', '.jsonl', '.ndjson', '.xlsx', '.parquet'],
      kinds: ['csv', 'tsv', 'json', 'parquet'],
      mimes: ['text/csv', 'application/json', 'application/vnd.apache.parquet'],
      multiple: true
    },
    keywords: ['sql', 'duckdb', 'query', 'csv', 'excel', 'parquet', 'json', 'join', 'group by', 'analytics', 'data'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'parquet-converter',
    category: 'data',
    milestone: 'M14.1',
    accepts: {
      extensions: ['.parquet', '.xlsx', '.csv', '.tsv', '.json', '.jsonl'],
      kinds: ['csv', 'tsv', 'json', 'parquet'],
      mimes: ['application/vnd.apache.parquet', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
    },
    keywords: ['parquet', 'excel', 'xlsx', 'csv', 'json', 'jsonl', 'convert', 'viewer', 'arrow'],
    load: loadUi
  },
  {
    slug: 'diagram-maker',
    category: 'design',
    secondaryCategories: ['developer'],
    milestone: 'M14.1',
    keywords: ['diagram', 'flowchart', 'mermaid', 'sequence', 'er diagram', 'gantt', 'mind map', 'chart', 'svg', 'png'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'text-from-scans',
    category: 'images',
    secondaryCategories: ['pdf'],
    milestone: 'M14.1',
    accepts: {
      extensions: ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.pdf'],
      kinds: ['png', 'jpeg', 'webp', 'bmp', 'gif', 'pdf'],
      mimes: ['image/*', 'application/pdf']
    },
    keywords: ['ocr', 'text recognition', 'scan', 'image to text', 'searchable pdf', 'tesseract', 'hindi', 'kannada', 'tamil', 'telugu'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'heic-to-jpg',
    category: 'images',
    milestone: 'M14.1',
    accepts: { extensions: ['.heic', '.heif'], kinds: ['heic'], mimes: ['image/heic', 'image/heif'], multiple: true },
    keywords: ['heic', 'heif', 'iphone', 'jpg', 'jpeg', 'png', 'convert', 'apple photos'],
    load: loadUi
  },
  {
    slug: 'ai-background-remover',
    category: 'images',
    milestone: 'M14.1',
    accepts: { extensions: ['.png', '.jpg', '.jpeg', '.webp'], kinds: ['png', 'jpeg', 'webp'], mimes: ['image/png', 'image/jpeg', 'image/webp'] },
    keywords: ['remove background', 'background remover', 'ai', 'cut out', 'transparent', 'png', 'product photo', 'portrait'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-to-word',
    category: 'pdf',
    milestone: 'M14.1',
    accepts: { extensions: ['.pdf'], kinds: ['pdf'], mimes: ['application/pdf'] },
    keywords: ['pdf to word', 'pdf to docx', 'convert', 'editable', 'word', 'docx'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'subtitle-tools',
    category: 'media',
    secondaryCategories: ['text'],
    milestone: 'M14.1',
    accepts: { extensions: ['.srt', '.vtt'], mimes: ['application/x-subrip', 'text/vtt'] },
    keywords: ['subtitles', 'srt', 'vtt', 'captions', 'shift', 'sync', 'delay', 'convert', 'frame rate'],
    load: loadUi
  },
  {
    slug: 'speech-to-text',
    category: 'media',
    milestone: 'M14.1',
    accepts: {
      extensions: ['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.webm', '.mp4', '.aac'],
      kinds: ['mp3', 'wav', 'ogg', 'flac', 'webm', 'mp4'],
      mimes: ['audio/*', 'video/*']
    },
    keywords: ['speech to text', 'transcribe', 'transcription', 'whisper', 'subtitles', 'srt', 'voice', 'ai', 'audio'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'upi-qr-generator',
    category: 'business',
    secondaryCategories: ['utilities'],
    milestone: 'M14.1',
    keywords: ['upi', 'qr', 'payment', 'india', 'bhim', 'gpay', 'phonepe', 'paytm', 'scan to pay'],
    load: loadUi
  },
  {
    slug: 'gst-calculator',
    category: 'business',
    milestone: 'M14.1',
    keywords: ['gst', 'india', 'tax', 'cgst', 'sgst', 'igst', 'invoice', 'inclusive', 'exclusive'],
    load: loadUi
  },
  {
    slug: 'income-tax-calculator',
    category: 'business',
    secondaryCategories: ['utilities'],
    milestone: 'M14.1',
    keywords: ['income tax', 'india', 'new regime', 'old regime', 'salary', 'tax slab', '87a', 'itr'],
    load: loadUi
  }
];

export default TOOLS;
