import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { MouseEvent, ReactNode } from 'react';
import { useAuth, formatCents } from '../lib/auth';
import { useAdmin } from '../lib/admin';
import { useCommunity } from '../lib/community-context';
import { useReferral } from '../lib/referral';
import { carryDestination, destinationFrom } from '../lib/return-to';
import { MODERATOR_ROLES } from '../pages/admin/CommunityPage';
import { Icon, LogoLockup, ThemeToggle, type IconName } from './Brand';

interface Props { children: ReactNode }

interface MenuLink { to: string; label: string; external?: boolean }
interface Group { label: string; icon: IconName; links: MenuLink[] }

const GROUPS: Group[] = [
  { label: 'Create', icon: 'create', links: [{ to: '/create/image', label: 'Image Studio' }, { to: '/create/video', label: 'Video Studio' }, { to: '/chat', label: 'Chat' }] },
  { label: 'Library', icon: 'book', links: [{ to: '/history', label: 'History' }, { to: '/recipes', label: 'Recipes' }, { to: '/batches', label: 'Batches' }] },
  { label: 'Developer tools', icon: 'code', links: [{ to: '/keys', label: 'API keys' }] },
  { label: 'Account', icon: 'user', links: [{ to: '/billing', label: 'Billing' }, { to: '/settings', label: 'Settings' }] },
];
const MCP_DOCS: MenuLink = { to: 'https://godance.ai/docs/#mcp', label: 'MCP documentation', external: true };
// The admin console's pages, each for the roles its page serves.
const ADMIN_PAGES: { link: MenuLink; roles?: readonly string[] }[] = [
  { link: { to: '/admin/proposals', label: 'Proposals' } },
  { link: { to: '/admin/catalog', label: 'Catalog' } },
  { link: { to: '/admin/users', label: 'Users' } },
  { link: { to: '/admin/overview', label: 'Overview' } },
  { link: { to: '/admin/features', label: 'Feature status' }, roles: ['ADMIN'] },
  // Moderation is for the roles the API lets moderate.
  { link: { to: '/admin/community', label: 'Community' }, roles: MODERATOR_ROLES },
];

// The sections the reader closed, kept across visits.
const COLLAPSED_KEY = 'gd-menu-collapsed';

function readCollapsed(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter((each): each is string => typeof each === 'string') : [];
  } catch {
    return [];
  }
}

/** The path is the link's page or a page below it. */
const holds = (link: MenuLink, path: string) =>
  !link.external && (path === link.to || path.startsWith(`${link.to}/`));

export default function Layout({ children }: Props) {
  const { user, logout } = useAuth();
  const { isAdmin, role, needsTwoFactor } = useAdmin();
  const { info: referral } = useReferral();
  const { open: communityOpen } = useCommunity();
  const navigate = useNavigate();
  // On the sign-in and sign-up pages, the header's links keep where the
  // visitor was going too (lib/return-to).
  const location = useLocation();
  const from = destinationFrom(location.state);
  const [logoutFailed, setLogoutFailed] = useState(false);

  const handleLogout = async () => {
    setLogoutFailed(false);
    try {
      await logout();
      navigate('/login');
    } catch {
      setLogoutFailed(true);
    }
  };

  // A child's account waiting for consent reaches no page but the waiting screen.
  const showNav = user !== null && user.ageStatus !== 'CONSENT_PENDING';
  // Following, Invite and Admin only while the account has them.
  const groups = GROUPS.map((group) => {
    const links = [...group.links];
    if (group.label === 'Library' && communityOpen) links.push({ to: '/following', label: 'Following' });
    if (group.label === 'Developer tools') links.push(MCP_DOCS);
    if (group.label === 'Account' && referral?.enabled) links.push({ to: '/referral', label: 'Invite' });
    // Staff without two-factor sign-in reach one page, which asks for it: a link, not a section.
    if (group.label === 'Account' && needsTwoFactor) links.push({ to: '/admin', label: 'Admin' });
    return { ...group, links };
  });
  if (isAdmin) {
    const pages = ADMIN_PAGES.filter((page) => !page.roles || page.roles.some((each) => each === role));
    groups.push({ label: 'Admin', icon: 'shield', links: pages.map((page) => page.link) });
  }

  // Every section starts open. One the reader closes stays closed until they open it, or until
  // one of its pages is shown.
  const current = groups.find((group) => group.links.some((link) => holds(link, location.pathname)))?.label ?? null;
  const [collapsed, setCollapsed] = useState<string[]>(readCollapsed);
  // Starts at none, so a page opened straight from its address opens its section too.
  const [shownGroup, setShownGroup] = useState<string | null>(null);
  if (current !== shownGroup) {
    setShownGroup(current);
    if (current && collapsed.includes(current)) setCollapsed(collapsed.filter((each) => each !== current));
  }
  // Stored only while a section is closed: with every section open, the browser keeps nothing.
  useEffect(() => {
    try {
      const value = collapsed.length > 0 ? JSON.stringify(collapsed) : null;
      if (localStorage.getItem(COLLAPSED_KEY) === value) return;
      if (value === null) localStorage.removeItem(COLLAPSED_KEY);
      else localStorage.setItem(COLLAPSED_KEY, value);
    } catch {
      // Without storage the menu still opens and closes; it just isn't remembered.
    }
  }, [collapsed]);
  const toggle = (label: string) =>
    setCollapsed((was) => (was.includes(label) ? was.filter((each) => each !== label) : [...was, label]));

  // Below the lg breakpoint the menu is a drawer, opened from the header.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [shownKey, setShownKey] = useState(location.key);
  if (location.key !== shownKey) {
    setShownKey(location.key);
    setMenuOpen(false);
  }
  const closeMenu = () => {
    setMenuOpen(false);
    menuButton.current?.focus();
  };
  // Choosing a link closes the drawer, the page already shown included.
  const closeOnLink = (event: MouseEvent) => {
    if ((event.target as Element).closest('a')) setMenuOpen(false);
  };
  useEffect(() => {
    if (!menuOpen) return;
    navRef.current?.querySelector('a')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const icon = (name: IconName) => (
    <span aria-hidden="true" className="flex shrink-0"><Icon name={name} size={16} /></span>
  );

  const menu = (
    <ul className="space-y-0.5">
      <li>
        <NavLink to="/dashboard" className={({ isActive }) => `nav-link flex items-center gap-2.5 ${isActive ? 'active' : ''}`}>
          {icon('dashboard')}Dashboard
        </NavLink>
      </li>
      {groups.map((group) => {
        const open = !collapsed.includes(group.label);
        const listId = `main-menu-${group.label.toLowerCase().replace(/\s+/g, '-')}`;
        return (
          <li key={group.label}>
            <button
              type="button"
              onClick={() => toggle(group.label)}
              aria-expanded={open}
              aria-controls={listId}
              className={`nav-link flex w-full items-center gap-2.5 ${group.label === current ? 'text-fg' : ''}`}
            >
              {icon(group.icon)}
              <span className="flex-1 text-left">{group.label}</span>
              <span aria-hidden="true" className={`flex text-fg-faint transition-transform ${open ? 'rotate-90' : ''}`}>
                <Icon name="chevronRight" size={14} />
              </span>
            </button>
            <ul id={listId} aria-label={group.label} hidden={!open}
                className="ml-[1.2rem] mt-0.5 space-y-0.5 border-l border-border pl-2">
              {group.links.map((link) => (
                <li key={link.to}>
                  {link.external ? (
                    <a href={link.to} className="nav-link block">{link.label}</a>
                  ) : (
                    <NavLink to={link.to} className={({ isActive }) => `nav-link block ${isActive ? 'active' : ''}`}>
                      {link.label}
                    </NavLink>
                  )}
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-screen flex flex-col bg-bg">
      <header className="bg-surface border-b border-border">
        <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex shrink-0 items-center gap-2">
            {showNav && (
              <button
                ref={menuButton}
                type="button"
                onClick={() => setMenuOpen((was) => !was)}
                aria-expanded={menuOpen}
                aria-controls="main-menu"
                aria-label="Menu"
                className="lg:hidden -ml-1.5 inline-flex h-[30px] w-[30px] items-center justify-center rounded-md
                           text-fg-muted transition-colors hover:bg-bg-muted hover:text-fg"
              >
                <Icon name="menu" size={18} />
              </button>
            )}
            <Link to="/" aria-label="Godance" className="shrink-0">
              <LogoLockup size={18} />
            </Link>
          </div>

          {user ? (
            // A long address is the part that gives way.
            <div className="flex min-w-0 items-center gap-3">
              <span className="hidden md:flex min-w-0 items-baseline text-sm text-fg-muted whitespace-nowrap">
                <span className="font-medium text-fg">{formatCents(user.creditBalanceCents)}</span>
                {user.hasEmail && (
                  <span title={user.email ?? undefined} className="min-w-0 truncate text-fg-faint">
                    &nbsp;· {user.email}
                  </span>
                )}
              </span>
              <ThemeToggle compact />
              <button
                onClick={() => void handleLogout()}
                className="shrink-0 whitespace-nowrap text-sm font-medium text-fg-muted hover:text-fg transition-colors"
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <ThemeToggle compact />
              <Link to="/login" state={carryDestination(from)}
                    className="text-sm font-medium text-fg-muted hover:text-fg transition-colors">
                Sign in
              </Link>
              <Link to="/signup" state={carryDestination(from)} className="btn btn-primary btn-sm">
                Start free
              </Link>
            </div>
          )}
        </div>
      </header>

      <div className="flex flex-1">
        {showNav && (
          <>
            {menuOpen && (
              <div aria-hidden="true" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-30 bg-black/40 lg:hidden" />
            )}
            {/* From lg up, a column on the left that stays in view; below it, the drawer. */}
            <div
              id="main-menu"
              className={`${menuOpen ? 'fixed inset-y-0 left-0 z-40 w-64 max-w-[85vw] shadow-lg' : 'hidden'}
                          border-r border-border bg-surface
                          lg:static lg:z-auto lg:block lg:w-56 lg:max-w-none lg:shrink-0 lg:shadow-none`}
            >
              <div className="flex h-full flex-col overflow-y-auto overscroll-contain lg:sticky lg:top-0 lg:h-auto lg:max-h-screen">
                <div className="flex items-center justify-between border-b border-border px-4 py-3 lg:hidden">
                  <LogoLockup size={18} />
                  <button
                    type="button"
                    onClick={closeMenu}
                    aria-label="Close menu"
                    className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-md
                               text-fg-muted transition-colors hover:bg-bg-muted hover:text-fg"
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <nav ref={navRef} aria-label="Main" onClick={closeOnLink} className="px-3 py-4">
                  {menu}
                </nav>
              </div>
            </div>
          </>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {logoutFailed && (
            <p role="alert" className="mx-auto w-full max-w-6xl px-6 pt-3 text-right text-sm text-danger">
              Couldn't log out. Try again.
            </p>
          )}

          <main className="flex-1">{children}</main>

          <footer className="border-t border-border py-4 text-center text-xs text-fg-faint">
            © {new Date().getFullYear()} Godance ·{' '}
            <a href="https://godance.ai" className="text-fg-muted hover:text-brand-600 transition-colors">
              godance.ai
            </a>
          </footer>
        </div>
      </div>
    </div>
  );
}
