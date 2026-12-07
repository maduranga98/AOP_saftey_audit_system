import { Link, NavLink, useLocation, useNavigate, useNavigationType, type To } from 'react-router-dom';
import { Suspense, useEffect, useLayoutEffect, useRef, type ComponentType, type ReactNode, type SVGProps } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { PORTALS, type Portal } from '@/types';
import { LogOutIcon, ShieldIcon } from './icons';
import { InstallIconButton } from './InstallButton';
import { NotificationsBell } from './NotificationsBell';
import { SyncBar } from './SyncBar';
import { Spinner, cx } from './ui';

export interface NavItem {
  to: To;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
}

/** Keeps `--header-h` equal to the sticky header's real height, so sticky/scroll offsets never hide content. */
function useHeaderHeight() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty('--header-h', `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--header-h');
    };
  }, []);
  return ref;
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-200 hover:text-slate-900 active:bg-slate-200',
  );
// Phone nav strip sits on the red header.
const stripNavClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-amber-400 text-slate-900' : 'text-red-100 hover:bg-brand-600 active:bg-brand-600',
  );

function PageFallback() {
  return (
    <div className="flex justify-center py-16 text-slate-400">
      <Spinner className="h-6 w-6" />
    </div>
  );
}

export function AppShell({ portal, nav, children }: { portal: Portal; nav?: NavItem[]; children: ReactNode }) {
  const { name, login, roles, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const navType = useNavigationType();
  const headerRef = useHeaderHeight();
  const stripRef = useRef<HTMLDivElement>(null);
  const otherPortals = (Object.keys(PORTALS) as Portal[]).filter((p) => p !== portal && roles.includes(PORTALS[p].role));
  const wide = portal === 'admin';
  const hasNav = Boolean(nav?.length);

  // New page: start at the top (Back keeps the browser's position), and keep the active tab visible in the phone nav strip.
  useEffect(() => {
    if (navType !== 'POP') window.scrollTo(0, 0);
    stripRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSignOut = async () => {
    await signOut();
    navigate(`${PORTALS[portal].path}/login`, { replace: true });
  };

  const content = <Suspense fallback={<PageFallback />}>{children}</Suspense>;

  return (
    <div className="flex min-h-dvh flex-col">
      <header ref={headerRef} className="sticky top-0 z-30 border-b border-brand-800 bg-brand-700 pt-[env(safe-area-inset-top)] text-white shadow-sm">
        <div className={cx('mx-auto flex h-14 items-center gap-2 px-4', wide ? 'max-w-7xl' : 'max-w-2xl')}>
          <Link to={PORTALS[portal].path} className="flex min-w-0 items-center gap-2 font-semibold">
            <ShieldIcon className="shrink-0 text-amber-300" />
            <span>AOP</span>
            <span className="hidden truncate text-sm font-normal text-red-100 sm:inline">· {PORTALS[portal].title}</span>
          </Link>
          <div className="ml-auto flex min-w-0 items-center gap-1">
            {otherPortals.map((p) => (
              <Link
                key={p}
                to={PORTALS[p].path}
                className="whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium text-red-50 ring-1 ring-inset ring-white/30 hover:bg-brand-600 sm:ring-0"
              >
                <span className="hidden sm:inline">Switch to </span>
                {PORTALS[p].title}
              </Link>
            ))}
            <div className="hidden min-w-0 pl-2 text-right leading-tight sm:block">
              <div className="truncate text-sm font-medium">{name}</div>
              <div className="truncate text-xs text-red-100">{login}</div>
            </div>
            <InstallIconButton />
            <NotificationsBell />
            <button
              onClick={onSignOut}
              className="ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-red-100 hover:bg-brand-600 hover:text-white"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOutIcon />
            </button>
          </div>
        </div>
        {hasNav && (
          <div ref={stripRef} className="no-scrollbar flex gap-1 overflow-x-auto border-t border-brand-600 px-2 py-1.5 md:hidden">
            {nav!.map((item) => (
              <NavLink key={String(item.to)} to={item.to} end={item.end} className={stripNavClass}>
                <item.icon width={16} height={16} />
                {item.label}
              </NavLink>
            ))}
          </div>
        )}
        <SyncBar />
      </header>

      {hasNav ? (
        <div className="mx-auto flex w-full max-w-7xl flex-1">
          <nav className="sticky top-[var(--header-h)] hidden h-[calc(100dvh-var(--header-h))] w-56 shrink-0 flex-col gap-1 overflow-y-auto border-r border-slate-200 bg-white px-3 py-6 md:flex">
            {nav!.map((item) => (
              <NavLink key={String(item.to)} to={item.to} end={item.end} className={navClass}>
                <item.icon width={18} height={18} />
                {item.label}
              </NavLink>
            ))}
          </nav>
          <main className="min-w-0 flex-1 px-4 py-5 sm:py-6 md:px-8">{content}</main>
        </div>
      ) : (
        <main className={cx('mx-auto w-full min-w-0 flex-1 px-4 py-5 sm:py-6', wide ? 'max-w-7xl' : 'max-w-2xl')}>{content}</main>
      )}
    </div>
  );
}
