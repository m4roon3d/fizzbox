import { useState } from 'react';
import { Monitor, Moon, Sun, Trash2 } from 'lucide-react';
import type { LocaleCode, ThemeMode } from '../../types/tool';
import { SUPPORTED_LOCALES, useT } from '../../i18n';
import {
  LIGHT_PALETTES,
  type LightPalette,
  clearAllLocalData,
  setPalette,
  setSidebarCollapsed,
  setTheme,
  usePreferences
} from '../../state/preferences';

export interface SettingsPageProps {
  onChangeLocale: (locale: LocaleCode) => void;
}

export function SettingsPage({ onChangeLocale }: SettingsPageProps) {
  const { t } = useT();
  const { theme, locale, sidebarCollapsed, palette, resolvedTheme } = usePreferences();
  const [cleared, setCleared] = useState(false);

  const themes: Array<{ mode: ThemeMode; label: string; icon: typeof Sun }> = [
    { mode: 'light', label: t('pages.settings.themeLight'), icon: Sun },
    { mode: 'dark', label: t('pages.settings.themeDark'), icon: Moon },
    { mode: 'system', label: t('pages.settings.themeSystem'), icon: Monitor }
  ];

  const handleClear = async () => {
    await clearAllLocalData();
    setCleared(true);
  };

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-4xl mx-auto space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
          {t('pages.settings.title')}
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-muted)]">
          {t('pages.settings.subtitle')}
        </p>
      </header>

      {/* Theme */}
      <section className="p-5 sm:p-6 bg-[var(--surface)] fz-surface space-y-3">
        <h2 className="text-base font-extrabold tracking-tight">
          {t('pages.settings.appearanceTitle')}
        </h2>
        <div className="grid grid-cols-3 gap-3 max-w-md">
          {themes.map(({ mode, label, icon: Icon }) => {
            const active = theme === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                aria-pressed={active}
                className="flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-extrabold fz-tactile-sm cursor-pointer"
                style={{
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: active ? 'var(--accent-yellow)' : 'var(--bg-subtle)',
                  color: active ? '#111111' : 'var(--ink)',
                  border: active ? 'var(--border)' : 'var(--border)'
                }}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Light theme style */}
      <section className="p-5 sm:p-6 bg-[var(--surface)] fz-surface space-y-3">
        <div>
          <h2 className="text-base font-extrabold tracking-tight">{t('pages.settings.paletteTitle')}</h2>
          <p className="text-xs text-[var(--ink-muted)]">{t('pages.settings.paletteHint')}</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {LIGHT_PALETTES.map((p: LightPalette) => {
            const active = palette === p;
            const name = t(`pages.settings.palette${p.charAt(0).toUpperCase()}${p.slice(1)}`);
            return (
              <button
                key={p}
                type="button"
                data-palette={p}
                data-theme="light"
                onClick={() => {
                  setPalette(p);
                  if (resolvedTheme === 'dark') setTheme('light');
                }}
                aria-pressed={active}
                className="fz-tile p-2.5 text-start cursor-pointer"
                style={{
                  background: 'var(--bg)',
                  color: 'var(--ink)',
                  outline: active ? '2px solid var(--ink)' : 'none',
                  outlineOffset: 2
                }}
              >
                <span className="block rounded-[8px] p-2.5 space-y-1.5" style={{ background: 'var(--surface)', border: 'var(--border)' }}>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full" style={{ background: 'var(--ink)' }} />
                    <span className="h-2 rounded-full flex-1" style={{ background: 'var(--line-strong)' }} />
                  </span>
                  <span className="block h-3 w-3/4 rounded" style={{ background: 'var(--highlight)' }} />
                  <span className="flex gap-1">
                    <span className="h-4 flex-1 rounded" style={{ background: 'var(--ink)' }} />
                    <span className="h-4 flex-1 rounded" style={{ background: 'var(--cream)', border: 'var(--border)' }} />
                  </span>
                </span>
                <span className="mt-2 flex items-center justify-between gap-2 text-sm font-bold">
                  {name}
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--brand)' }} />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Language */}
      <section className="p-5 sm:p-6 bg-[var(--surface)] fz-surface space-y-3">
        <h2 className="text-base font-extrabold tracking-tight">
          {t('pages.settings.languageTitle')}
        </h2>
        <p className="text-xs text-[var(--ink-muted)]">{t('pages.settings.languageHint')}</p>
        <select
          aria-label={t('pages.settings.languageTitle')}
          value={locale}
          onChange={(e) => onChangeLocale(e.target.value as LocaleCode)}
          className="fz-select max-w-sm w-full"
        >
          {SUPPORTED_LOCALES.map((loc) => (
            <option key={loc.code} value={loc.code}>
              {loc.code.toUpperCase()} — {loc.nativeName} ({loc.englishName}) [{loc.dir.toUpperCase()}]
            </option>
          ))}
        </select>
      </section>

      {/* Workspace */}
      <section className="p-5 sm:p-6 bg-[var(--surface)] fz-surface space-y-4">
        <h2 className="text-base font-extrabold tracking-tight">
          {t('pages.settings.workspaceTitle')}
        </h2>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <span className="text-sm font-semibold">{t('pages.settings.sidebarLabel')}</span>
          <input
            type="checkbox"
            checked={sidebarCollapsed}
            onChange={(e) => setSidebarCollapsed(e.target.checked)}
            className="w-5 h-5 accent-[var(--brand)] cursor-pointer"
          />
        </label>

      </section>

      {/* Data Wipe */}
      <section className="p-5 sm:p-6 bg-[var(--surface)] fz-surface space-y-3">
        <h2 className="text-base font-extrabold tracking-tight">
          {t('pages.settings.dataTitle')}
        </h2>
        <p className="text-xs text-[var(--ink-muted)]">{t('pages.settings.dataDesc')}</p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold fz-tactile-sm cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-coral)',
              color: '#111111',
              border: 'var(--border)',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>{t('pages.settings.clearDataBtn')}</span>
          </button>

          {cleared && (
            <span className="fz-pill fz-pill-mint">{t('pages.settings.clearedNotice')}</span>
          )}
        </div>
      </section>
    </div>
  );
}
