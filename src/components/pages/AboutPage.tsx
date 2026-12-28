import { Code2, Scale, ShieldCheck, WifiOff } from 'lucide-react';
import { useT } from '../../i18n';
import { getAllTools } from '../../tools/registry';

export function AboutPage() {
  const { t } = useT();
  const count = getAllTools().length;

  const cards = [
    { icon: ShieldCheck, accent: 'var(--accent-mint)', title: t('pages.about.privateTitle'), body: t('pages.about.privateBody') },
    { icon: WifiOff, accent: 'var(--accent-sky)', title: t('pages.about.offlineTitle'), body: t('pages.about.offlineBody') },
    { icon: Code2, accent: 'var(--accent-lavender)', title: t('pages.about.sourceTitle'), body: t('pages.about.sourceBody'), href: 'https://github.com/m4roon3d/fizzbox' },
    { icon: Scale, accent: 'var(--accent-yellow)', title: t('pages.about.creditsTitle'), body: `${t('pages.about.creditsBody')} ${t('pages.about.iconsCredit')}`, href: 'https://github.com/jellykitsite/jellykitsite.github.io' }
  ];

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-4xl mx-auto space-y-6">
      <header className="space-y-2">
        <h1 className="fz-display text-3xl sm:text-5xl">
          fizzbox<span className="fz-wordmark-dot">.</span>
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-muted)]">
          {t('pages.about.subtitle', { count })}
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {cards.map(({ icon: Icon, accent, title, body, href }) => {
          const inner = (
            <>
              <span className="fz-icon-bubble w-10 h-10" style={{ background: accent }}>
                <Icon className="w-5 h-5" aria-hidden="true" />
              </span>
              <h2 className="font-bold text-base">{title}</h2>
              <p className="text-sm text-[var(--ink-muted)] leading-relaxed">{body}</p>
            </>
          );
          return href ? (
            <a key={title} href={href} target="_blank" rel="noopener noreferrer" className="fz-tile p-5 space-y-2 block">
              {inner}
            </a>
          ) : (
            <div key={title} className="fz-tile p-5 space-y-2">
              {inner}
            </div>
          );
        })}
      </div>
    </div>
  );
}
