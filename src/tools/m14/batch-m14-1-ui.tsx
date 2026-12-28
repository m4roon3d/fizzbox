import { lazy } from 'react';
import type { ToolComponentProps } from '../../types/tool';

const SqlOnFiles = lazy(() => import('./m14-sql-on-files'));
const ParquetConverter = lazy(() => import('./m14-parquet-converter'));
const DiagramMaker = lazy(() => import('./m14-diagram-maker'));
const TextFromScans = lazy(() => import('./m14-text-from-scans'));
const HeicToJpg = lazy(() => import('./m14-heic-to-jpg'));
const AiBackgroundRemover = lazy(() => import('./m14-ai-background-remover'));
const PdfToWord = lazy(() => import('./m14-pdf-to-word'));
const SubtitleTools = lazy(() => import('./m14-subtitle-tools'));
const SpeechToText = lazy(() => import('./m14-speech-to-text'));
const UpiQr = lazy(() => import('./m14-upi-qr'));
const GstCalculator = lazy(() => import('./m14-gst-calculator'));
const IncomeTaxCalculator = lazy(() => import('./m14-income-tax'));

const BY_SLUG: Record<string, React.LazyExoticComponent<React.ComponentType<ToolComponentProps>>> = {
  'sql-on-files': SqlOnFiles,
  'parquet-converter': ParquetConverter,
  'diagram-maker': DiagramMaker,
  'text-from-scans': TextFromScans,
  'heic-to-jpg': HeicToJpg,
  'ai-background-remover': AiBackgroundRemover,
  'pdf-to-word': PdfToWord,
  'subtitle-tools': SubtitleTools,
  'speech-to-text': SpeechToText,
  'upi-qr-generator': UpiQr,
  'gst-calculator': GstCalculator,
  'income-tax-calculator': IncomeTaxCalculator
};

export default function BatchM141Ui(props: ToolComponentProps) {
  const Tool = BY_SLUG[props.tool.slug];
  if (!Tool) return null;
  return <Tool {...props} />;
}
