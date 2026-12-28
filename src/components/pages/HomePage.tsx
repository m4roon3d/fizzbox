import { useRef, useState } from 'react';
import { ArrowUpRight, ClipboardPaste, FolderOpen, Search, ShieldCheck, Star, WifiOff } from 'lucide-react';
import { useT } from '../../i18n';
import { toggleFavorite, useFavorites } from '../../state/favorites-recents';
import {
  CATEGORY_METAS,
  getAllTools,
  getFeaturedTools,
  getToolsByCategory
} from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';

export interface HomePageProps {
  onNavigate: (canonicalPath: string) => void;
  onFilePicked: (file: File, source: 'drop' | 'pick' | 'paste') => void;
  onTriggerPaste: () => void;
  onOpenSearch: () => void;
}

const BUBBLES = [
  { size: 46, left: '6%', delay: '0s', dur: '9s' },
  { size: 18, left: '18%', delay: '2.2s', dur: '7s' },
  { size: 30, left: '33%', delay: '4s', dur: '10s' },
  { size: 12, left: '47%', delay: '1s', dur: '6s' },
  { size: 38, left: '63%', delay: '3.1s', dur: '11s' },
  { size: 16, left: '76%', delay: '0.6s', dur: '7.5s' },
  { size: 26, left: '88%', delay: '5s', dur: '9.5s' }
];

export function HomePage({ onNavigate, onFilePicked, onTriggerPaste, onOpenSearch }: HomePageProps) {
  const { t, toolMeta } = useT();
  const favorites = useFavorites();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const featuredTools = getFeaturedTools(8);
  const toolCount = getAllTools().length;

  return (
    <div className="px-4 sm:px-8 py-5 sm:py-8 max-w-6xl mx-auto space-y-10">
      {/* Hero */}
      <section className="fz-hero relative overflow-hidden p-6 sm:p-10">
        <div className="fz-bubbles" aria-hidden="true">
          {BUBBLES.map((b, i) => (
            <span
              key={i}
              className="fz-bubble"
              style={{
                width: b.size,
                height: b.size,
                left: b.left,
                animationDelay: b.delay,
                animationDuration: b.dur
              }}
            />
          ))}
        </div>

        <div className="relative space-y-5 max-w-2xl">
          <span className="fz-chip">
            <span className="fz-dot" aria-hidden="true" />
            {t('home.eyebrow')}
          </span>

          <h1 className="fz-display text-4xl sm:text-6xl leading-[1.02]">
            {t('home.headlinePart1')}{' '}
            <span className="fz-gradient-text">
              {t('home.headlinePart2')} {t('home.headlineHighlight')}
            </span>
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-[var(--ink-muted)]">
            {t('home.subcopyPrefix')} <strong className="text-[var(--ink)]">{t('home.subcopyBold')}</strong>{' '}
            {t('home.subcopySuffix')}
          </p>

          <button type="button" onClick={onOpenSearch} className="fz-searchbar w-full sm:max-w-lg">
            <Search className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="flex-1 text-start truncate">{t('nav.searchPlaceholder')}</span>
            <kbd className="fz-keycap hidden sm:inline-flex">/</kbd>
          </button>

          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="fz-chip">
              <span className="fz-display text-sm">{toolCount}</span> {t('home.statToolsLabel').toLowerCase()}
            </span>
            <span className="fz-chip">
              <span className="fz-display text-sm">{CATEGORY_METAS.length}</span>{' '}
              {t('home.statCategoriesLabel').toLowerCase()}
            </span>
            <span className="fz-chip">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> {t('home.nothingLeaves')}
            </span>
            <span className="fz-chip">
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" /> {t('home.offlineChip')}
            </span>
          </div>
        </div>
      </section>

      {/* Drop zone */}
      <section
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
        className="fz-dropzone p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between"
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
        <div className="flex items-center gap-4">
          <span className="fz-icon-bubble w-12 h-12" style={{ background: 'var(--accent-yellow)' }}>
            <FolderOpen className="w-6 h-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="fz-display text-xl sm:text-2xl">{t('home.dropTitle')}</h2>
            <p className="text-sm text-[var(--ink-muted)]">{t('home.dropSubtitle')}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => fileInputRef.current?.click()} className="fz-btn fz-btn-primary">
            {t('home.chooseFile')}
          </button>
          <button type="button" onClick={onTriggerPaste} className="fz-btn">
            <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
            {t('home.pasteBtn')}
          </button>
        </div>
      </section>

      {/* Categories */}
      <section aria-labelledby="categories-overview-heading" className="space-y-4">
        <div>
          <h2 id="categories-overview-heading" className="fz-display text-2xl">
            {t('home.categoriesHeading')}
          </h2>
          <p className="text-sm text-[var(--ink-muted)]">{t('home.categoriesSub')}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {CATEGORY_METAS.map((cat) => {
            const count = getToolsByCategory(cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigate(`/${cat.id}/`)}
                className="fz-tile p-4 text-start cursor-pointer flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="fz-icon-bubble w-10 h-10" style={{ background: cat.accentVar }}>
                    <CategoryIcon category={cat.id} className="w-5 h-5" />
                  </span>
                  <span className="fz-count">{count}</span>
                </div>
                <div>
                  <h3 className="font-bold text-base">{t(`categories.${cat.id}.name`)}</h3>
                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed line-clamp-2">
                    {t(`categories.${cat.id}.description`)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured tools */}
      {featuredTools.length > 0 && (
        <section aria-labelledby="featured-tools-heading" className="space-y-4">
          <h2 id="featured-tools-heading" className="fz-display text-2xl">
            {t('home.popularHeading')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {featuredTools.map((tool) => {
              const cat = CATEGORY_METAS.find((c) => c.id === tool.category) ?? CATEGORY_METAS[0];
              const meta = toolMeta(tool.slug);
              const starred = favorites.includes(tool.slug);
              return (
                <div key={tool.slug} className="fz-tile p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="fz-icon-bubble w-8 h-8" style={{ background: cat.accentVar }}>
                      <CategoryIcon category={tool.category} className="w-4 h-4" />
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(tool.slug)}
                      aria-label={starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd')}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className="w-4 h-4"
                        fill={starred ? 'var(--brand)' : 'none'}
                        stroke={starred ? 'var(--brand)' : 'currentColor'}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/tools/${tool.slug}/`)}
                    className="flex items-center gap-1 text-start font-bold text-sm hover:underline cursor-pointer"
                  >
                    {meta.name}
                    <ArrowUpRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                  </button>
                  <p className="text-xs text-[var(--ink-muted)] line-clamp-2">{meta.shortDesc}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
