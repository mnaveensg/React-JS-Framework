import { ArrowRight, Building2, Globe2, KeyRound, ScrollText, ShieldCheck, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card } from '@/components/ui';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { ROUTES } from '@/config/constants';
import { useAppSelector } from '@/store/hooks';

const FEATURES = [
  { key: 'roles', icon: Building2, tone: 'from-indigo-500 to-blue-500' },
  { key: 'access', icon: KeyRound, tone: 'from-violet-500 to-purple-500' },
  { key: 'audit', icon: ScrollText, tone: 'from-emerald-500 to-teal-500' },
  { key: 'security', icon: ShieldCheck, tone: 'from-rose-500 to-orange-500' },
  { key: 'scale', icon: Zap, tone: 'from-amber-500 to-yellow-500' },
  { key: 'i18n', icon: Globe2, tone: 'from-sky-500 to-cyan-500' },
];

export const HomePage = () => {
  const { t } = useTranslation();
  const isAuthenticated = useAppSelector((state) => state.auth.status === 'authenticated');

  return (
    <div className="relative isolate min-h-dvh overflow-hidden">
      {/* Decorative gradient blobs; purely visual so hidden from assistive tech. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-24 -top-24 size-96 rounded-full bg-brand-400/30 blur-3xl dark:bg-brand-500/20" />
        <div className="absolute -right-24 top-40 size-96 rounded-full bg-violet-400/30 blur-3xl dark:bg-violet-500/20" />
        <div className="absolute bottom-0 left-1/3 size-80 rounded-full bg-sky-300/20 blur-3xl dark:bg-sky-500/10" />
      </div>

      <PublicHeader />

      <main>
        <section className="mx-auto flex max-w-4xl flex-col items-center px-4 pb-16 pt-14 text-center sm:px-6 sm:pt-20 lg:pt-28">
          <Badge variant="brand" className="mb-6 px-3 py-1 text-sm">
            <ShieldCheck className="size-4" aria-hidden />
            {t('home.badge')}
          </Badge>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            {t('home.title')} <span className="text-gradient">{t('home.titleHighlight')}</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base text-content-muted sm:text-lg">{t('home.subtitle')}</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link to={isAuthenticated ? ROUTES.app : ROUTES.login}>
              <Button size="lg" className="w-full sm:w-auto">
                {isAuthenticated ? t('home.ctaSecondary') : t('home.ctaPrimary')}
                <ArrowRight className="size-5" aria-hidden />
              </Button>
            </Link>
          </div>
        </section>

        <section aria-labelledby="features-title" className="mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
          <h2 id="features-title" className="mb-8 text-center text-2xl font-bold tracking-tight sm:text-3xl">
            {t('home.featuresTitle')}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ key, icon: Icon, tone }) => (
              <Card key={key} className="group p-6 transition-all hover:-translate-y-1 hover:shadow-xl">
                <span
                  className={`mb-4 flex size-12 items-center justify-center rounded-2xl bg-linear-to-br ${tone} text-white shadow-md`}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <h3 className="text-lg font-semibold">{t(`home.features.${key}.title`)}</h3>
                <p className="mt-1.5 text-sm text-content-muted">{t(`home.features.${key}.text`)}</p>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-6 text-center text-sm text-content-muted">
        © {new Date().getFullYear()} {t('common.appName')}. {t('home.footer')}
      </footer>
    </div>
  );
};

export default HomePage;
