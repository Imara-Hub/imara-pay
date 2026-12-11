'use client';

/**
 * Admin frame: checks the session (→ login page when there is none), shows the menu for
 * the person's role (staff: orders only), and shares the account with every page (useAdmin).
 * Computers: menu on the left, which folds down to icons only (remembered on this device;
 * shortcut Ctrl/⌘ + B). Phones: slim top bar + app-style tab bar at the bottom; "More" opens
 * the rest of the menu, the account and log out.
 */
import { Box, Flex, Spinner, Stack, Text } from '@chakra-ui/react';
import {
  BarChart3,
  ClipboardList,
  Coins,
  LayoutDashboard,
  LogOut,
  Menu,
  type LucideIcon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Settings,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { Logo } from '@/components/public/Logo';
import { adminApi, type Me, type Overview } from '@/lib/adminApi';
import { InstallButton } from './InstallButton';
import { BRAND_ORANGE, BRAND_TEAL } from '@/theme/brand';

type NavItem = { href: string; label: string; icon: LucideIcon; ownerOnly?: boolean };

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Daily work',
    items: [
      { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/admin/orders', label: 'Orders', icon: ClipboardList },
    ],
  },
  {
    title: 'Business',
    items: [
      { href: '/admin/finance', label: 'Finance', icon: BarChart3, ownerOnly: true },
      { href: '/admin/services', label: 'Services & prices', icon: Package, ownerOnly: true },
      { href: '/admin/rates', label: 'Exchange rate', icon: Coins, ownerOnly: true },
    ],
  },
  {
    title: 'Account',
    items: [
      { href: '/admin/scan', label: 'Log in a computer', icon: QrCode },
      { href: '/admin/settings', label: 'Settings', icon: Settings, ownerOnly: true },
      { href: '/admin/team', label: 'Team', icon: Users, ownerOnly: true },
    ],
  },
];
const ALL = SECTIONS.flatMap((s) => s.items);
/** Phone tab bar: these first (when the role allows them), then "More". */
const TAB_ORDER = ['/admin', '/admin/orders', '/admin/services', '/admin/finance'];
const SHORT: Record<string, string> = { '/admin': 'Home', '/admin/services': 'Services', '/admin/scan': 'Log in PC' };

const WIDE = 248;
const NARROW = 76;
const STORE_KEY = 'imara-admin-sidebar';
const SIDEBAR_BG = `linear-gradient(180deg, ${BRAND_TEAL} 0%, #083F3D 100%)`;

const AdminContext = createContext<Me | null>(null);

/** The logged-in admin (inside the admin pages only). */
export function useAdmin(): Me {
  const me = useContext(AdminContext);
  if (!me) throw new Error('useAdmin outside AdminShell');
  return me;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [todo, setTodo] = useState(0);
  const [more, setMore] = useState(false);
  // The menu only appears after the session check (client side), so reading storage here is safe.
  const [collapsed, setCollapsed] = useState(() => typeof window !== 'undefined' && localStorage.getItem(STORE_KEY) === 'collapsed');

  useEffect(() => {
    adminApi<Me>('/auth/me')
      .then(setMe)
      .catch(() => router.replace('/admin/login'));
  }, [router]);

  // "needs you" count next to Orders; refreshed when moving between pages
  useEffect(() => {
    if (!me) return;
    adminApi<Overview>('/orders/overview')
      .then((o) => setTodo(o.toActivate + o.quotes))
      .catch(() => {});
  }, [me, path]);

  // close the phone "More" panel when the page changes
  useEffect(() => setMore(false), [path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMore(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function toggle() {
    setCollapsed((c) => {
      localStorage.setItem(STORE_KEY, c ? 'open' : 'collapsed');
      return !c;
    });
  }

  async function logout() {
    await adminApi('/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/admin/login');
  }

  if (!me) {
    return (
      <Flex minH="100dvh" align="center" justify="center" bg="gray.50">
        <Spinner color={BRAND_TEAL} size="lg" />
      </Flex>
    );
  }

  const owner = me.role === 'OWNER';
  const sections = SECTIONS.map((s) => ({ ...s, items: s.items.filter((i) => !i.ownerOnly || owner) })).filter((s) => s.items.length);
  const active = (href: string) => (href === '/admin' ? path === '/admin' : path.startsWith(href));
  const ownerPage = ALL.some((n) => n.ownerOnly && path.startsWith(n.href));
  const badge = (href: string) => (href === '/admin/orders' && todo > 0 ? todo : 0);
  const allowed = sections.flatMap((s) => s.items);
  const tabs = TAB_ORDER.map((h) => allowed.find((i) => i.href === h)).filter((i): i is NavItem => !!i);
  const rest = allowed.filter((i) => !tabs.includes(i));
  const moreActive = rest.some((i) => active(i.href));

  return (
    <AdminContext.Provider value={me}>
      <Flex minH="100dvh" direction={{ base: 'column', md: 'row' }} bg="#f6f8f7">
        {/* ── Computers: side menu ─────────────────────────────── */}
        <Flex
          as="nav"
          aria-label="Admin menu"
          display={{ base: 'none', md: 'flex' }}
          direction="column"
          color="white"
          w={`${collapsed ? NARROW : WIDE}px`}
          flexShrink={0}
          position="sticky"
          top="0"
          h="100dvh"
          px="3"
          py="5"
          transition="width 0.22s ease"
          style={{ background: SIDEBAR_BG }}
          boxShadow="1px 0 0 rgba(0,0,0,0.08)"
          zIndex={2}
        >
          {/* logo + fold button */}
          <Flex align="center" justify={collapsed ? 'center' : 'space-between'} h="10" mb="6" px={collapsed ? '0' : '2'}>
            <Link href="/admin" aria-label="Imara Pay admin – dashboard">
              {collapsed ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src="/brand/mark.png" alt="" width={40} height={40} style={{ display: 'block' }} />
              ) : (
                <Logo variant="white" height={30} eager />
              )}
            </Link>
            {!collapsed && <FoldButton collapsed={false} onClick={toggle} />}
          </Flex>
          {collapsed && (
            <Flex justify="center" mb="4">
              <FoldButton collapsed onClick={toggle} />
            </Flex>
          )}

          {/* menu */}
          <Stack gap="5" flex="1" mx="-3" px="3" overflowY={collapsed ? 'visible' : 'auto'} overflowX={collapsed ? 'visible' : 'hidden'} css={{ scrollbarWidth: 'none' }}>
            {sections.map((section) => (
              <Box key={section.title}>
                {collapsed ? (
                  <Box h="1px" bg="whiteAlpha.200" mx="3" mb="3" />
                ) : (
                  <Text px="3" mb="2" fontSize="2xs" fontWeight="700" letterSpacing="0.12em" textTransform="uppercase" color="whiteAlpha.600">
                    {section.title}
                  </Text>
                )}
                <Stack gap="1">
                  {section.items.map((item) => (
                    <SideLink key={item.href} item={item} on={active(item.href)} collapsed={collapsed} badge={badge(item.href)} />
                  ))}
                </Stack>
              </Box>
            ))}
          </Stack>

          {/* account */}
          {!collapsed && (
            <Box mt="4">
              <InstallButton variant="sidebar" />
            </Box>
          )}
          <Box pt="4" mt={collapsed ? '4' : '0'} borderTopWidth="1px" borderColor="whiteAlpha.200">
            <Flex align="center" gap="3" px={collapsed ? '0' : '2'} justify={collapsed ? 'center' : 'start'} direction={collapsed ? 'column' : 'row'}>
              <Avatar email={me.email} owner={owner} />
              {!collapsed && (
                <Box flex="1" minW="0">
                  <Text fontSize="sm" fontWeight="600" truncate title={me.email}>
                    {me.email}
                  </Text>
                  <Text fontSize="xs" color={owner ? '#FFC46B' : 'whiteAlpha.700'} fontWeight="600">
                    {owner ? 'Owner' : 'Staff'}
                  </Text>
                </Box>
              )}
              <Flex
                as="button"
                onClick={logout}
                aria-label="Log out"
                title="Log out"
                w="9"
                h="9"
                flexShrink={0}
                rounded="lg"
                align="center"
                justify="center"
                color="whiteAlpha.800"
                _hover={{ bg: 'whiteAlpha.200', color: 'white' }}
                transition="all 0.15s"
                cursor="pointer"
              >
                <LogOut size={17} />
              </Flex>
            </Flex>
          </Box>
        </Flex>

        {/* ── Phones: slim top bar ─────────────────────────────── */}
        <Flex
          display={{ base: 'flex', md: 'none' }}
          justify="space-between"
          align="center"
          color="white"
          px="4"
          h="14"
          style={{ background: SIDEBAR_BG, paddingTop: 'env(safe-area-inset-top)', boxSizing: 'content-box' }}
          position="sticky"
          top="0"
          zIndex={3}
        >
          <Link href="/admin" aria-label="Dashboard">
            <Logo variant="white" height={26} eager />
          </Link>
          <Flex as="button" onClick={() => setMore(true)} aria-label="Account and more" align="center" cursor="pointer">
            <Avatar email={me.email} owner={owner} small />
          </Flex>
        </Flex>

        {/* ── Phones: tab bar at the bottom ───────────────────────── */}
        <Flex
          as="nav"
          aria-label="Admin menu"
          display={{ base: 'flex', md: 'none' }}
          position="fixed"
          bottom="0"
          left="0"
          right="0"
          zIndex={4}
          bg="white"
          borderTopWidth="1px"
          borderColor="gray.200"
          boxShadow="0 -6px 20px -12px rgba(0,0,0,0.25)"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {tabs.map((item) => (
            <TabLink key={item.href} label={SHORT[item.href] ?? item.label} icon={item.icon} href={item.href} on={active(item.href) && !more} badge={badge(item.href)} />
          ))}
          <TabLink label="More" icon={Menu} on={more || moreActive} onClick={() => setMore(true)} />
        </Flex>

        {/* ── Phones: "More" panel ─────────────────────────────────── */}
        {more && (
          <Box display={{ base: 'block', md: 'none' }} position="fixed" inset="0" zIndex={10}>
            <Box position="absolute" inset="0" bg="blackAlpha.500" onClick={() => setMore(false)} />
            <Box
              role="dialog"
              aria-modal="true"
              aria-label="More"
              position="absolute"
              left="0"
              right="0"
              bottom="0"
              bg="white"
              roundedTop="2xl"
              px="4"
              pt="3"
              maxH="85dvh"
              overflowY="auto"
              boxShadow="0 -12px 40px -10px rgba(0,0,0,0.35)"
              style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom))' }}
            >
              <Box w="10" h="1" rounded="full" bg="gray.300" mx="auto" mb="3" />
              <Flex align="center" gap="3" mb="4">
                <Avatar email={me.email} owner={owner} />
                <Box flex="1" minW="0">
                  <Text fontSize="sm" fontWeight="700" color="gray.900" truncate>
                    {me.email}
                  </Text>
                  <Text fontSize="xs" fontWeight="600" color={owner ? '#B76E00' : 'gray.500'}>
                    {owner ? 'Owner' : 'Staff'}
                  </Text>
                </Box>
                <Flex as="button" onClick={() => setMore(false)} aria-label="Close" w="9" h="9" rounded="full" align="center" justify="center" bg="gray.100" color="gray.700" cursor="pointer">
                  <X size={18} />
                </Flex>
              </Flex>
              <Stack gap="1">
                {rest.map(({ href, label, icon: Icon }) => {
                  const on = active(href);
                  return (
                    <Link key={href} href={href} aria-current={on ? 'page' : undefined}>
                      <Flex align="center" gap="3" h="12" px="3" rounded="xl" fontWeight={on ? '700' : '500'} color={on ? BRAND_TEAL : 'gray.800'} bg={on ? '#E6F2F1' : 'transparent'} _active={{ bg: 'gray.100' }}>
                        <Icon size={20} />
                        <Text flex="1">{label}</Text>
                      </Flex>
                    </Link>
                  );
                })}
              </Stack>
              <Box mt="3">
                <InstallButton variant="card" />
              </Box>
              <Flex
                as="button"
                onClick={logout}
                mt="3"
                w="full"
                align="center"
                gap="3"
                h="12"
                px="3"
                rounded="xl"
                color="red.600"
                fontWeight="600"
                cursor="pointer"
                _active={{ bg: 'red.50' }}
              >
                <LogOut size={20} />
                Log out
              </Flex>
            </Box>
          </Box>
        )}

        <Box
          as="main"
          flex="1"
          minW="0"
          px={{ base: '3', md: '8' }}
          pt={{ base: '4', md: '8' }}
          pb={{ base: 'calc(88px + env(safe-area-inset-bottom))', md: '8' }}
        >
          {ownerPage && !owner ? <Text color="gray.600">This page is for owners only.</Text> : children}
        </Box>
      </Flex>
    </AdminContext.Provider>
  );
}

function SideLink({ item: { href, label, icon: Icon }, on, collapsed, badge }: { item: NavItem; on: boolean; collapsed: boolean; badge: number }) {
  return (
    <Link href={href} aria-label={collapsed ? label : undefined} aria-current={on ? 'page' : undefined}>
      <Flex
        className="group"
        position="relative"
        align="center"
        justify={collapsed ? 'center' : 'start'}
        gap="3"
        h="10"
        px={collapsed ? '0' : '3'}
        rounded="xl"
        whiteSpace="nowrap"
        fontSize="sm"
        fontWeight={on ? '700' : '500'}
        bg={on ? 'white' : 'transparent'}
        color={on ? BRAND_TEAL : 'whiteAlpha.800'}
        boxShadow={on ? '0 6px 16px -8px rgba(0,0,0,0.45)' : undefined}
        _hover={on ? undefined : { bg: 'whiteAlpha.200', color: 'white' }}
        transition="background 0.15s, color 0.15s"
      >
        {/* orange marker on the current page */}
        {on && <Box position="absolute" left="-12px" top="2" bottom="2" w="1" roundedRight="full" style={{ background: BRAND_ORANGE }} />}
        <Box position="relative" flexShrink={0} display="flex">
          <Icon size={19} strokeWidth={on ? 2.3 : 2} />
          {collapsed && badge > 0 && (
            <Flex position="absolute" top="-6px" right="-9px" minW="17px" h="17px" px="1" rounded="full" align="center" justify="center" fontSize="10px" fontWeight="800" lineHeight="1" color="white" boxShadow="0 0 0 2px #0C5856" style={{ background: BRAND_ORANGE }}>
              {badge > 9 ? '9+' : badge}
            </Flex>
          )}
        </Box>
        {!collapsed && (
          <>
            <Text flex="1" truncate>
              {label}
            </Text>
            {badge > 0 && <Count n={badge} />}
          </>
        )}
        {/* name bubble when only icons show */}
        {collapsed && (
          <Box
            position="absolute"
            left="calc(100% + 14px)"
            top="50%"
            transform="translateY(-50%)"
            px="2.5"
            py="1.5"
            rounded="md"
            bg="gray.900"
            color="white"
            fontSize="xs"
            fontWeight="600"
            whiteSpace="nowrap"
            pointerEvents="none"
            opacity="0"
            visibility="hidden"
            transition="opacity 0.12s"
            _groupHover={{ opacity: 1, visibility: 'visible' }}
            _groupFocusVisible={{ opacity: 1, visibility: 'visible' }}
            boxShadow="lg"
            zIndex={10}
          >
            {label}
            {badge > 0 ? ` · ${badge} to do` : ''}
          </Box>
        )}
      </Flex>
    </Link>
  );
}

/** One button of the phone tab bar (a link, or a button for "More"). */
function TabLink({ label, icon: Icon, href, on, badge = 0, onClick }: { label: string; icon: LucideIcon; href?: string; on: boolean; badge?: number; onClick?: () => void }) {
  const inner = (
    <Flex direction="column" align="center" justify="center" gap="1" h="16" color={on ? BRAND_TEAL : 'gray.500'} position="relative">
      <Box position="relative" display="flex">
        <Icon size={22} strokeWidth={on ? 2.4 : 2} />
        {badge > 0 && (
          <Flex position="absolute" top="-6px" right="-11px" minW="18px" h="18px" px="1" rounded="full" align="center" justify="center" fontSize="10px" fontWeight="800" lineHeight="1" color="white" boxShadow="0 0 0 2px white" style={{ background: BRAND_ORANGE }}>
            {badge > 9 ? '9+' : badge}
          </Flex>
        )}
      </Box>
      <Text fontSize="11px" fontWeight={on ? '700' : '500'} lineHeight="1">
        {label}
      </Text>
      {on && <Box position="absolute" top="0" w="8" h="3px" roundedBottom="full" style={{ background: BRAND_ORANGE }} />}
    </Flex>
  );
  return href ? (
    <Box asChild flex="1" minW="0">
      <Link href={href} aria-current={on ? 'page' : undefined} aria-label={badge ? `${label}, ${badge} to do` : undefined}>
        {inner}
      </Link>
    </Box>
  ) : (
    <Box as="button" flex="1" minW="0" onClick={onClick} cursor="pointer" aria-haspopup="dialog">
      {inner}
    </Box>
  );
}

function FoldButton({ collapsed, onClick }: { collapsed: boolean; onClick: () => void }) {
  const label = collapsed ? 'Expand menu (Ctrl+B)' : 'Collapse menu (Ctrl+B)';
  return (
    <Flex
      as="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      w="8"
      h="8"
      rounded="lg"
      align="center"
      justify="center"
      color="whiteAlpha.700"
      _hover={{ bg: 'whiteAlpha.200', color: 'white' }}
      transition="all 0.15s"
      cursor="pointer"
    >
      {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
    </Flex>
  );
}

function Avatar({ email, owner, small }: { email: string; owner: boolean; small?: boolean }) {
  const size = small ? '8' : '9';
  return (
    <Flex
      w={size}
      h={size}
      flexShrink={0}
      rounded="full"
      align="center"
      justify="center"
      fontWeight="800"
      fontSize={small ? 'xs' : 'sm'}
      color={owner ? '#3b2300' : 'white'}
      bg={owner ? '#FFC46B' : 'whiteAlpha.300'}
      boxShadow="0 0 0 2px rgba(255,255,255,0.25)"
      title={`${email} · ${owner ? 'Owner' : 'Staff'}`}
    >
      {email.charAt(0).toUpperCase()}
    </Flex>
  );
}

function Count({ n }: { n: number }) {
  return (
    <Flex px="1.5" minW="22px" h="22px" rounded="full" align="center" justify="center" fontSize="11px" fontWeight="800" lineHeight="1" color="white" flexShrink={0} style={{ background: BRAND_ORANGE }}>
      {n > 99 ? '99+' : n}
    </Flex>
  );
}
