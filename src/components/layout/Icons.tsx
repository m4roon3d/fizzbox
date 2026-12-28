import type { CategoryId } from '../../types/tool';
import {
  Braces,
  BriefcaseBusiness,
  Calculator,
  Database,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Megaphone,
  Palette,
  ShieldCheck,
  Type
} from 'lucide-react';
import { getToolIcon } from '../../tools/tool-icons';

export function XLogoIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function CategoryIcon({
  category,
  className = 'w-4 h-4'
}: {
  category: CategoryId;
  className?: string;
}) {
  switch (category) {
    case 'images':
      return <ImageIcon className={className} aria-hidden="true" />;
    case 'pdf':
      return <FileText className={className} aria-hidden="true" />;
    case 'data':
      return <Database className={className} aria-hidden="true" />;
    case 'developer':
      return <Braces className={className} aria-hidden="true" />;
    case 'text':
      return <Type className={className} aria-hidden="true" />;
    case 'design':
      return <Palette className={className} aria-hidden="true" />;
    case 'files':
      return <FolderOpen className={className} aria-hidden="true" />;
    case 'utilities':
      return <Calculator className={className} aria-hidden="true" />;
    case 'media':
      return <Film className={className} aria-hidden="true" />;
    case 'business':
      return <BriefcaseBusiness className={className} aria-hidden="true" />;
    case 'security':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'social':
      return <Megaphone className={className} aria-hidden="true" />;
  }
}

/** The tool's own icon, falling back to its category icon. */
export function ToolIcon({
  slug,
  category,
  className = 'w-4 h-4'
}: {
  slug: string;
  category: CategoryId;
  className?: string;
}) {
  const Icon = getToolIcon(slug);
  if (!Icon) return <CategoryIcon category={category} className={className} />;
  return <Icon className={className} aria-hidden="true" />;
}
