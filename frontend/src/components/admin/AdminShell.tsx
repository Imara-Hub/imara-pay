'use client';

/**
 * Admin frame: checks the session (→ login page when there is none), shows the menu for
 * the person's role (staff: orders only), and shares the account with every page (useAdmin).
 * Computers: menu on the left, which folds down to icons only (remembered on this device;
 * shortcut Ctrl/⌘ + B). Phones: top bar + scrollable menu.
 */
import { Box, Flex, Spinner, Stack, Text } from '@chakra-ui/react';
import {
  BarChart3,
  ClipboardList,
  Coins,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Settings,
  Users,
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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

        {/* ── Phones: top bar + scrollable menu ─────────────────── */}
        <Box as="nav" aria-label="Admin menu" display={{ base: 'block', md: 'none' }} color="white" px="3" pt="3" pb="2" style={{ background: SIDEBAR_BG }} position="sticky" top="0" zIndex={3}>
          <Flex justify="space-between" align="center" mb="3" px="1">
            <Link href="/admin" aria-label="Dashboard">
              <Logo variant="white" height={26} eager />
            </Link>
            <Flex align="center" gap="2">
              <InstallButton variant="icon" />
              <Link href="/admin/scan" aria-label="Log in a computer" title="Log in a computer">
                <Flex w="8" h="8" rounded="lg" align="center" justify="center" _hover={{ bg: 'whiteAlpha.200' }}>
                  <QrCode size={16} />
                </Flex>
              </Link>
              <Avatar email={me.email} owner={owner} small />
              <Flex as="button" onClick={logout} aria-label="Log out" w="8" h="8" rounded="lg" align="center" justify="center" _hover={{ bg: 'whiteAlpha.200' }}>
                <LogOut size={16} />
              </Flex>
            </Flex>
          </Flex>
          <Flex gap="1" overflowX="auto" mx="-1" px="1" css={{ scrollbarWidth: 'none' }}>
            {sections
              .flatMap((s) => s.items)
              .map(({ href, label, icon: Icon }) => {
                const on = active(href);
                return (
                  <Link key={href} href={href}>
                    <Flex
                      align="center"
                      gap="2"
                      px="3"
                      py="2"
                      rounded="lg"
                      whiteSpace="nowrap"
                      fontSize="sm"
                      fontWeight={on ? '700' : '500'}
                      bg={on ? 'white' : 'whiteAlpha.100'}
                      color={on ? BRAND_TEAL : 'whiteAlpha.900'}
                    >
                      <Icon size={16} />
                      {label}
                      {badge(href) > 0 && <Count n={badge(href)} />}
                    </Flex>
                  </Link>
                );
              })}
          </Flex>
        </Box>

        <Box as="main" flex="1" minW="0" px={{ base: '3', md: '8' }} py={{ base: '4', md: '8' }}>
          {path === '/admin' && (
            <Box display={{ base: 'block', md: 'none' }} mb="4">
              <InstallButton variant="card" />
            </Box>
          )}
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
