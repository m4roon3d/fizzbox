import { useMemo, useState, type CSSProperties } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { CategoryId, ToolDefinition } from '../../types/tool';
import { useT } from '../../i18n';
import { CATEGORY_METAS, getAllTools, getToolsByCategory } from '../../tools/registry';
import { CategoryIcon, ToolIcon } from '../layout/Icons';

export interface AllToolsPageProps {
  onNavigate: (canonicalPath: string) => void;
}

const PICKS_PER_CATEGORY = 3;

function stagger(i: number): CSSProperties {
  return { ['--i' as string]: i } as CSSProperties;
}

function sectionId(id: CategoryId): string {
  return `all-tools-${id}`;
}

/** Featured tools first, then the rest in registry order. */
function startingPicks(tools: ToolDefinition[]): ToolDefinition[] {
  return [...tools.filter((t) => t.featured), ...tools.filter((t) => !t.featured)].slice(
    0,
    PICKS_PER_CATEGORY
  );
}

export function AllToolsPage({ onNavigate }: AllToolsPageProps) {
  const { t, toolMeta } = useT();
  const [filter, setFilter] = useState('');

  const allTools = getAllTools();
  const categories = useMemo(
    () =>
      [...CATEGORY_METAS]
        .sort((a, b) => a.order - b.order)
        .map((meta) => ({
          meta,
          tools: getToolsByCategory(meta.id),
          own: allTools.filter((tool) => tool.category === meta.id)
        })),
    [allTools]
  );

  const query = filter.trim().toLowerCase();
  const filteredSections = useMemo(() => {
    if (!query) return categories;
    return categories.map((c) => ({
      ...c,
      own: c.own.filter((tool) => {
        const meta = toolMeta(tool.slug);
        return (
          meta.name.toLowerCase().includes(query) ||
          meta.shortDesc.toLowerCase().includes(query) ||
          tool.slug.includes(query) ||
          tool.keywords.some((k) => k.toLowerCase().includes(query))
        );
      })
    }));
  }, [categories, query, toolMeta]);
  const matchCount = filteredSections.reduce((n, c) => n + c.own.length, 0);

  const jumpTo = (id: CategoryId) => {
    document.getElementById(sectionId(id))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openTool = (slug: string) => onNavigate(`/tools/${slug}/`);

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-6xl mx-auto space-y-10">
      {/* Header with category chips */}
      <header className="space-y-4">
        <div className="space-y-1.5">
          <h1 className="fz-display text-[2.2rem] sm:text-[3rem] leading-[1.02]">
            {t('pages.allTools.title')}
          </h1>
          <p className="text-sm sm:text-base text-[var(--ink-muted)]">
            {t('pages.allTools.subtitle', {
              count: allTools.length,
              categories: categories.length
            })}
          </p>
        </div>
        <nav aria-label={t('pages.allTools.jumpLabel')} className="flex flex-wrap gap-2">
          {categories.map(({ meta, tools }) => (
            <button
              key={meta.id}
              type="button"
              onClick={() => jumpTo(meta.id)}
              className="fz-chip cursor-pointer inline-flex items-center gap-1.5"
            >
              <span
                className="fz-icon-bubble w-5 h-5"
                style={{ background: meta.accentVar, borderRadius: '6px' }}
              >
                <CategoryIcon category={meta.id} className="w-3 h-3" />
              </span>
              <span className="font-semibold">{t(`categories.${meta.id}.name`)}</span>
              <span className="font-mono-fz text-[11px] text-[var(--ink-muted)]">{tools.length}</span>
            </button>
          ))}
        </nav>
      </header>

      {/* Categories at a glance */}
      <section className="space-y-4" aria-labelledby="glance-heading">
        <div className="space-y-1">
          <h2 id="glance-heading" className="fz-display fz-section-title text-2xl sm:text-[1.7rem]">
            {t('pages.allTools.glanceTitle')}
          </h2>
          <p className="text-sm text-[var(--ink-muted)]">{t('pages.allTools.glanceIntro')}</p>
        </div>

        {/* Wide screens: a table */}
        <div className="hidden md:block fz-tile overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-start bg-[var(--bg)] border-b border-[var(--line)]">
                <th scope="col" className="fz-label text-start px-4 py-3 w-[22%]">
                  {t('pages.allTools.colCategory')}
                </th>
                <th scope="col" className="fz-label text-end px-4 py-3 w-[8%]">
                  {t('pages.allTools.colCount')}
                </th>
                <th scope="col" className="fz-label text-start px-4 py-3">
                  {t('pages.allTools.colCovers')}
                </th>
                <th scope="col" className="fz-label text-start px-4 py-3 w-[34%]">
                  {t('pages.allTools.colPicks')}
                </th>
              </tr>
            </thead>
            <tbody>
              {categories.map(({ meta, tools }) => (
                <tr key={meta.id} className="border-b border-[var(--line)] last:border-b-0 align-top">
                  <th scope="row" className="px-4 py-3 text-start font-normal">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/${meta.id}/`)}
                      className="inline-flex items-center gap-2.5 font-bold cursor-pointer hover:underline"
                    >
                      <span className="fz-icon-bubble w-8 h-8" style={{ background: meta.accentVar }}>
                        <CategoryIcon category={meta.id} className="w-4 h-4" />
                      </span>
                      {t(`categories.${meta.id}.name`)}
                    </button>
                  </th>
                  <td className="px-4 py-3 text-end font-mono-fz font-bold pt-[1.15rem]">
                    {tools.length}
                  </td>
                  <td className="px-4 py-3 text-[var(--ink-muted)] leading-relaxed pt-[1.05rem]">
                    {t(`categories.${meta.id}.description`)}
                  </td>
                  <td className="px-4 py-3">
                    <ul className="flex flex-col gap-1.5 pt-0.5">
                      {startingPicks(tools).map((tool) => (
                        <li key={tool.slug}>
                          <button
                            type="button"
                            onClick={() => openTool(tool.slug)}
                            className="inline-flex items-center gap-2 text-start cursor-pointer hover:underline"
                          >
                            <ToolIcon
                              slug={tool.slug}
                              category={tool.category}
                              className="w-3.5 h-3.5 shrink-0 text-[var(--ink-muted)]"
                            />
                            <span className="font-semibold">{toolMeta(tool.slug).name}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Phones: one card per category */}
        <div className="md:hidden grid grid-cols-1 gap-3 fz-stagger">
          {categories.map(({ meta, tools }, i) => (
            <div key={meta.id} className="fz-tile p-4 space-y-3" style={stagger(i)}>
              <button
                type="button"
                onClick={() => onNavigate(`/${meta.id}/`)}
                className="w-full flex items-center justify-between gap-3 text-start cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="fz-icon-bubble w-9 h-9" style={{ background: meta.accentVar }}>
                    <CategoryIcon category={meta.id} className="w-4 h-4" />
                  </span>
                  <span className="font-extrabold">{t(`categories.${meta.id}.name`)}</span>
                </span>
                <span className="fz-count">{tools.length}</span>
              </button>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                {t(`categories.${meta.id}.description`)}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {startingPicks(tools).map((tool) => (
                  <button
                    key={tool.slug}
                    type="button"
                    onClick={() => openTool(tool.slug)}
                    className="fz-chip text-xs cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <ToolIcon slug={tool.slug} category={tool.category} className="w-3.5 h-3.5" />
                    {toolMeta(tool.slug).name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Every tool, by category */}
      <section className="space-y-6" aria-labelledby="every-tool-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <h2 id="every-tool-heading" className="fz-display fz-section-title text-2xl sm:text-[1.7rem]">
            {t('pages.allTools.listTitle')}
          </h2>
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t('pages.allTools.filterPlaceholder', { count: allTools.length })}
              aria-label={t('pages.allTools.filterPlaceholder', { count: allTools.length })}
              className="fz-input"
              style={{ paddingInlineStart: '2.25rem' }}
            />
          </div>
        </div>

        {query && matchCount === 0 && (
          <div className="p-8 text-center fz-tile">
            <p className="text-sm font-bold">{t('pages.allTools.emptyFilter', { query: filter })}</p>
          </div>
        )}

        {filteredSections
          .filter((c) => c.own.length > 0)
          .map(({ meta, own }) => (
            <div key={meta.id} id={sectionId(meta.id)} className="space-y-3 scroll-mt-20">
              <div className="flex items-center gap-2.5">
                <span className="fz-icon-bubble w-7 h-7" style={{ background: meta.accentVar }}>
                  <CategoryIcon category={meta.id} className="w-3.5 h-3.5" />
                </span>
                <h3 className="font-extrabold text-lg tracking-tight">
                  {t(`categories.${meta.id}.name`)}
                </h3>
                <span className="font-mono-fz text-xs text-[var(--ink-muted)]">{own.length}</span>
                <button
                  type="button"
                  onClick={() => onNavigate(`/${meta.id}/`)}
                  className="ms-auto inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer"
                >
                  {t('nav.openCategory', { name: t(`categories.${meta.id}.name`) })}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {own.map((tool) => {
                  const m = toolMeta(tool.slug);
                  return (
                    <button
                      key={tool.slug}
                      type="button"
                      onClick={() => openTool(tool.slug)}
                      className="fz-tile p-3 flex items-start gap-3 text-start cursor-pointer"
                    >
                      <span className="fz-icon-bubble w-9 h-9" style={{ background: meta.accentVar }}>
                        <ToolIcon slug={tool.slug} category={tool.category} className="w-[18px] h-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold text-sm leading-tight">{m.name}</span>
                        <span className="block text-xs text-[var(--ink-muted)] leading-snug mt-0.5 line-clamp-2">
                          {m.shortDesc}
                        </span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-1 opacity-50" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
      </section>
    </div>
  );
}
