import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, ClipboardPaste, Info, LayoutGrid, Plus, Search, Star } from 'lucide-react';
import { useT } from '../../i18n';
import { toggleFavorite, useFavorites, useRecents } from '../../state/favorites-recents';
import { CATEGORY_METAS, getAllTools, getToolBySlug, getToolsByCategory } from '../../tools/registry';
import type { ToolDefinition } from '../../types/tool';
import { CategoryIcon, ToolIcon } from '../layout/Icons';

export interface HomePageProps {
  onNavigate: (canonicalPath: string) => void;
  onFilePicked: (file: File, source: 'drop' | 'pick' | 'paste') => void;
  onTriggerPaste: () => void;
  onOpenSearch: () => void;
}

const QUICK_PICKS = [
  'image-compress', 'image-convert', 'image-resize', 'pdf-merge', 'pdf-split', 'pdf-compress',
  'csv-studio', 'json-formatter', 'password-generator', 'qr-generator', 'unit-converter', 'word-counter'
];

const START_LIST = [
  'photo-editor', 'pdf-editor', 'screenshot-studio', 'remove-background', 'pdf-sign', 'pdf-to-jpg',
  'invoice-generator', 'color-tools', 'markdown-editor', 'regex-tester', 'zip-create', 'pdf-to-images'
];

const SIDE_PICKS = ['pdf-merge', 'image-compress', 'json-formatter', 'qr-generator', 'password-generator'];

const SEARCH_HINTS = ['merge two PDFs', 'compress a photo', 'format JSON', 'make a QR code', 'count words', 'convert HEIC to JPG'];

function accentFor(tool: ToolDefinition): string {
  return (CATEGORY_METAS.find((c) => c.id === tool.category) ?? CATEGORY_METAS[0]).accentVar;
}

function pick(slugs: string[]): ToolDefinition[] {
  return slugs.map((s) => getToolBySlug(s)).filter((t): t is ToolDefinition => Boolean(t));
}

function useTypewriter(words: string[]): string {
  const [text, setText] = useState('');
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setText(words[0]);
      return;
    }
    let word = 0;
    let len = 0;
    let deleting = false;
    let timer = 0;
    const tick = () => {
      const w = words[word];
      len += deleting ? -1 : 1;
      setText(w.slice(0, len));
      let delay = deleting ? 35 : 70;
      if (!deleting && len === w.length) {
        deleting = true;
        delay = 1600;
      } else if (deleting && len === 0) {
        deleting = false;
        word = (word + 1) % words.length;
        delay = 300;
      }
      timer = window.setTimeout(tick, delay);
    };
    timer = window.setTimeout(tick, 600);
    return () => window.clearTimeout(timer);
  }, [words]);
  return text;
}

function stagger(i: number): CSSProperties {
  return { ['--i' as string]: i } as CSSProperties;
}

export function HomePage({ onNavigate, onFilePicked, onTriggerPaste, onOpenSearch }: HomePageProps) {
  const { t, toolMeta } = useT();
  const favorites = useFavorites();
  const recents = useRecents();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [popped, setPopped] = useState<string | null>(null);
  const hint = useTypewriter(SEARCH_HINTS);

  const toolCount = getAllTools().length;
  const quick = pick(QUICK_PICKS);
  const start = pick(START_LIST);
  const side = pick(SIDE_PICKS);
  const recentTools = pick(recents.slice(0, 6).map((r) => r.slug));
  const favTools = pick(favorites.slice(0, 6));

  const star = (slug: string) => {
    toggleFavorite(slug);
    setPopped(slug);
    window.setTimeout(() => setPopped(null), 450);
  };

  const toolRow = (tool: ToolDefinition, i: number, numbered = false) => {
    const meta = toolMeta(tool.slug);
    return (
      <button
        key={tool.slug}
        type="button"
        onClick={() => onNavigate(`/tools/${tool.slug}/`)}
        className="fz-row w-full cursor-pointer"
        style={stagger(i)}
      >
        {numbered && <span className="fz-row-num">{String(i + 1).padStart(2, '0')}</span>}
        <span className="fz-icon-bubble w-9 h-9" style={{ background: accentFor(tool) }}>
          <ToolIcon slug={tool.slug} category={tool.category} className="w-4 h-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-[0.95rem] truncate">{meta.name}</span>
          <span className="block text-xs text-[var(--ink-muted)]">{t(`categories.${tool.category}.name`)}</span>
        </span>
        {!numbered && <ArrowRight className="w-4 h-4 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />}
      </button>
    );
  };

  return (
    <div className="px-4 sm:px-8 lg:px-10 py-6 sm:py-10 max-w-[1200px] mx-auto space-y-14 fz-fade-in">
      {/* Hero + side panel */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-8 lg:gap-10 items-start">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="fz-chip">
              <span className="fz-dot" aria-hidden="true" />
              {t('home.eyebrow')}
            </span>
            <span className="fz-chip">
              <strong>{toolCount}</strong> {t('home.statToolsLabel').toLowerCase()}
            </span>
          </div>

          <h1 className="fz-display text-[2.6rem] sm:text-[4.1rem] leading-[0.98]">
            <span className="block">{t('home.headlinePart1')}</span>
            <span className="block text-[2rem] sm:text-[2.9rem] mt-2">
              {t('home.headlinePart2')} <span className="fz-highlight">{t('home.headlineHighlight')}</span>
            </span>
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-[var(--ink)] max-w-xl">
            {t('home.subcopyPrefix')} <strong className="font-bold">{t('home.subcopyBold')}</strong>{' '}
            {t('home.subcopySuffix')}
          </p>

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={onOpenSearch} className="fz-btn fz-btn-yellow">
              <Search className="w-4 h-4" aria-hidden="true" />
              {t('home.ctaSearch', { count: toolCount })}
            </button>
            <button type="button" onClick={() => onNavigate('/images/')} className="fz-btn">
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              {t('home.ctaBrowse')}
            </button>
            <button type="button" onClick={() => onNavigate('/about/')} className="fz-btn">
              <Info className="w-4 h-4" aria-hidden="true" />
              {t('nav.about')}
            </button>
          </div>

          {/* Drop card */}
          <div
            data-drag-over={dragOver ? 'true' : 'false'}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) onFilePicked(dropped, 'drop');
            }}
            className="fz-dropcard p-5 sm:p-6 space-y-4"
          >
            <input
              ref={fileInputRef}
              type="file"
              aria-label={t('home.chooseFile')}
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) onFilePicked(picked, 'pick');
                e.target.value = '';
              }}
            />
            <div className="flex items-start justify-between gap-3">
              <span className="fz-plus-tile">
                <Plus className="w-8 h-8 stroke-[2.25]" aria-hidden="true" />
              </span>
              <span className="fz-chip text-xs">{t('home.dropTag')}</span>
            </div>
            <div>
              <h2 className="fz-display text-3xl sm:text-4xl">{t('home.dropTitle')}</h2>
              <p className="font-semibold mt-1">{t('home.dropSubtitle')}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2.5">
                <button type="button" onClick={() => fileInputRef.current?.click()} className="fz-btn fz-btn-primary">
                  {t('home.chooseFile')}
                </button>
                <button type="button" onClick={onTriggerPaste} className="fz-btn">
                  <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
                  {t('home.pasteBtn')}
                </button>
              </div>
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink-muted)]">
                <span className="fz-dot" aria-hidden="true" />
                {t('home.nothingLeaves')}
              </span>
            </div>
          </div>
        </div>

        {/* Side panel */}
        <aside className="fz-tile overflow-hidden" aria-label={t('home.picksTitle')}>
          <div className="p-4 sm:p-5 border-b border-[var(--line)] space-y-3">
            <div className="fz-label">{t('home.picksTitle')}</div>
            <button type="button" onClick={onOpenSearch} className="fz-searchbar w-full">
              <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-start truncate">
                {t('home.tryLabel')} <span className="text-[var(--ink)] fz-typewriter">{hint}</span>
              </span>
              <kbd className="fz-keycap">/</kbd>
            </button>
          </div>
          <div className="p-2 fz-stagger">{side.map((tool, i) => toolRow(tool, i))}</div>
          <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--bg)] text-xs text-[var(--ink-muted)] flex items-center justify-between gap-2">
            <span>{t('home.installTip')}</span>
          </div>
        </aside>
      </section>

      {/* Quick picks */}
      <section className="space-y-4" aria-labelledby="quick-heading">
        <h2 id="quick-heading" className="fz-display fz-section-title text-2xl sm:text-[1.7rem]">
          {t('home.quickTitle')}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 fz-stagger">
          {quick.map((tool, i) => (
            <button
              key={tool.slug}
              type="button"
              onClick={() => onNavigate(`/tools/${tool.slug}/`)}
              className="fz-tile p-2.5 flex items-center gap-3 text-start cursor-pointer"
              style={stagger(i)}
            >
              <span className="fz-icon-bubble w-10 h-10" style={{ background: accentFor(tool) }}>
                <ToolIcon slug={tool.slug} category={tool.category} className="w-[18px] h-[18px]" />
              </span>
              <span className="font-bold text-sm leading-tight">{toolMeta(tool.slug).name}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Your corner: recents + favourites */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-6">
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <h2 className="fz-display fz-section-title text-2xl sm:text-[1.7rem] flex-1">{t('home.recentTitle')}</h2>
            <button type="button" onClick={() => onNavigate('/recent/')} className="text-sm font-bold hover:underline cursor-pointer">
              {t('home.seeAll')} →
            </button>
          </div>
          {recentTools.length > 0 ? (
            <div className="fz-tile p-2 grid grid-cols-1 sm:grid-cols-2 fz-stagger">{recentTools.map((tool, i) => toolRow(tool, i))}</div>
          ) : (
            <div className="fz-empty p-6 sm:p-8 min-h-[150px] flex flex-col justify-center">
              <div className="font-bold text-lg">{t('home.recentEmptyTitle')}</div>
              <p className="text-sm text-[var(--ink-muted)] mt-1 max-w-md">{t('home.recentEmptyBody')}</p>
            </div>
          )}
        </div>
        <div className="space-y-4">
          <h2 className="fz-display fz-section-title text-2xl sm:text-[1.7rem]">{t('home.favTitle')}</h2>
          {favTools.length > 0 ? (
            <div className="fz-tile p-2 fz-stagger">{favTools.map((tool, i) => toolRow(tool, i))}</div>
          ) : (
            <div className="fz-tile p-6 min-h-[150px]">
              <Star className="w-6 h-6" aria-hidden="true" />
              <div className="font-bold text-lg mt-3">{t('home.favEmptyTitle')}</div>
              <p className="text-sm text-[var(--ink-muted)] mt-1">{t('home.favEmptyBody')}</p>
            </div>
          )}
        </div>
      </section>

      {/* Start with these */}
      <section className="grid grid-cols-1 lg:grid-cols-[0.75fr_1.6fr] gap-6 lg:gap-10 items-start">
        <div className="space-y-2 lg:sticky lg:top-24">
          <div className="fz-label">{t('home.startLabel')}</div>
          <h2 className="fz-display text-4xl sm:text-5xl leading-none">{t('home.startTitle')}</h2>
          <p className="text-sm sm:text-base text-[var(--ink-muted)] max-w-xs">{t('home.startBody')}</p>
        </div>
        <div className="fz-tile p-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 fz-stagger">
          {start.map((tool, i) => {
            const starred = favorites.includes(tool.slug);
            return (
              <div key={tool.slug} className="relative" style={stagger(i)}>
                {toolRow(tool, i, true)}
                <button
                  type="button"
                  onClick={() => star(tool.slug)}
                  aria-label={starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd')}
                  className="absolute end-3 top-1/2 -translate-y-1/2 p-1.5 cursor-pointer"
                >
                  <Star
                    className={`w-4 h-4 ${popped === tool.slug ? 'fz-star-pop' : ''}`}
                    fill={starred ? 'var(--highlight)' : 'none'}
                    stroke={starred ? '#b48a12' : 'var(--ink-muted)'}
                    aria-hidden="true"
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Categories */}
      <section className="space-y-4" aria-labelledby="categories-overview-heading">
        <h2 id="categories-overview-heading" className="fz-display fz-section-title text-2xl sm:text-[1.7rem]">
          {t('home.categoriesHeading')}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 fz-stagger">
          {CATEGORY_METAS.map((cat, i) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate(`/${cat.id}/`)}
              className="fz-tile p-4 text-start cursor-pointer flex flex-col gap-3"
              style={stagger(i)}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="fz-icon-bubble w-11 h-11" style={{ background: cat.accentVar }}>
                  <CategoryIcon category={cat.id} className="w-5 h-5" />
                </span>
                <span className="fz-count">{getToolsByCategory(cat.id).length}</span>
              </div>
              <div>
                <h3 className="font-extrabold text-base tracking-tight">{t(`categories.${cat.id}.name`)}</h3>
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed line-clamp-2">
                  {t(`categories.${cat.id}.description`)}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
