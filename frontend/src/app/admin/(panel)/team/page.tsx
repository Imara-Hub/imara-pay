'use client';

/**
 * Team (owners): who can open the admin and on which devices, invite someone (one-time link
 * to send them), change a role, sign someone out everywhere, remove access.
 */
import { Badge, Box, Button, chakra, Dialog, Flex, Grid, Heading, HStack, IconButton, Input, Menu, Portal, Skeleton, Stack, Text } from '@chakra-ui/react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  LogOut,
  type LucideIcon,
  MessageCircle,
  MoreHorizontal,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { adminApi, type AdminRole, errorText, when } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';

type Member = {
  id: string;
  email: string;
  role: AdminRole;
  twoStepReady: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  isYou: boolean;
  devices: { device: string; since: string }[];
};
type Invite = { id: string; email: string; role: AdminRole; expiresAt: string; createdAt: string; invitedBy: string | null };
type Team = { admins: Member[]; invites: Invite[] };

const ROLES: { role: AdminRole; name: string; icon: LucideIcon; can: string[]; cannot: string[] }[] = [
  {
    role: 'STAFF',
    name: 'Staff',
    icon: Users,
    can: ['See and handle orders', 'Mark payments and activations'],
    cannot: ['Costs, profit and finance', 'Prices, rate and settings', 'Team'],
  },
  {
    role: 'OWNER',
    name: 'Owner',
    icon: Crown,
    can: ['Everything staff can do', 'Costs, profit and finance', 'Prices, rate and settings', 'Invite and remove people'],
    cannot: [],
  },
];

/** "3 min ago", "yesterday", "12 Nov" */
function ago(iso: string | null) {
  if (!iso) return 'never';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 2 * 86400) return 'yesterday';
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} days ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
const daysLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));
/** a steady colour per person, so avatars are easy to tell apart */
const AVATAR = ['#0C5856', '#E07800', '#2B6CB0', '#805AD5', '#C53030', '#2F855A'];
const avatarColor = (s: string) => AVATAR[[...s].reduce((t, c) => t + c.charCodeAt(0), 0) % AVATAR.length];

function Panel(props: React.ComponentProps<typeof Box>) {
  return <Box bg="white" rounded="xl" borderWidth="1px" borderColor="gray.100" boxShadow="0 1px 2px rgba(4,32,30,0.04)" {...props} />;
}

type Confirm = { title: string; text: string; action: string; danger?: boolean; run: () => Promise<string | void> };

export default function TeamPage() {
  const [team, setTeam] = useState<Team | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminRole>('STAFF');
  const [link, setLink] = useState<{ email: string; role: AdminRole; url: string; qrSvg: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const load = useCallback(
    () =>
      adminApi<Team>('/team')
        .then(setTeam)
        .catch((e) => setMsg({ ok: false, text: errorText(e) })),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  async function act(key: string, fn: () => Promise<string | void>) {
    setBusy(key);
    setMsg(null);
    try {
      const text = await fn();
      if (text) setMsg({ ok: true, text });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) });
    } finally {
      setBusy(null);
    }
  }

  function createLink(forEmail: string, forRole: AdminRole) {
    return act('invite', async () => {
      const r = await adminApi<{ email: string; url: string; qrSvg: string }>('/team/invites', { method: 'POST', body: { email: forEmail, role: forRole } });
      setLink({ email: r.email, role: forRole, url: r.url, qrSvg: r.qrSvg });
      setCopied(false);
      setEmail('');
    });
  }

  function invite(e: FormEvent) {
    e.preventDefault();
    createLink(email, role);
  }

  async function copy() {
    if (!link) return;
    await navigator.clipboard.writeText(link.url).catch(() => {});
    setCopied(true);
  }

  if (!team)
    return msg ? (
      <Text color="red.600">{msg.text}</Text>
    ) : (
      <Box maxW="1100px">
        <Skeleton h="56px" mb="5" rounded="lg" />
        <Skeleton h="90px" mb="5" rounded="xl" />
        <Skeleton h="320px" rounded="xl" />
      </Box>
    );

  const owners = team.admins.filter((a) => a.role === 'OWNER').length;
  const noTwoStep = team.admins.filter((a) => !a.twoStepReady);
  const whatsapp = link
    ? `https://wa.me/?text=${encodeURIComponent(`Hello! Here is your invitation to the Imara Pay admin. Open it to create your account (works once, for 7 days):\n${link.url}`)}`
    : '';

  return (
    <Box maxW="1100px">
      <Box mb="5">
        <Heading size="2xl" fontWeight="800">
          Team
        </Heading>
        <Text color="gray.600" fontSize="sm">
          Who can open the admin. Nobody can sign up alone: they need an invite link from an owner.
        </Text>
      </Box>

      <Grid templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }} gap="4" mb="5">
        <Stat icon={Users} label="Members" value={team.admins.length} sub={`${owners} owner${owners === 1 ? '' : 's'} · ${team.admins.length - owners} staff`} />
        <Stat
          icon={Smartphone}
          label="Signed in now"
          value={team.admins.filter((a) => a.devices.length > 0).length}
          sub={`${team.admins.reduce((t, a) => t + a.devices.length, 0)} devices in total`}
        />
        <Stat icon={Clock} label="Pending invites" value={team.invites.length} sub={team.invites.length ? 'waiting to join' : 'none waiting'} />
        <Stat
          icon={noTwoStep.length ? ShieldAlert : ShieldCheck}
          label="2-step code"
          value={team.admins.length - noTwoStep.length}
          sub={noTwoStep.length ? `${noTwoStep.length} not set up yet` : 'everyone is protected'}
          warn={noTwoStep.length > 0}
        />
      </Grid>

      {msg && (
        <Flex
          mb="4"
          px="4"
          py="3"
          rounded="lg"
          fontSize="sm"
          align="center"
          justify="space-between"
          bg={msg.ok ? 'green.50' : 'red.50'}
          color={msg.ok ? 'green.800' : 'red.700'}
          role={msg.ok ? 'status' : 'alert'}
        >
          <Text>{msg.text}</Text>
          <IconButton aria-label="Close" size="2xs" variant="ghost" onClick={() => setMsg(null)}>
            <X size={14} />
          </IconButton>
        </Flex>
      )}

      <Grid templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 380px' }} gap="5" alignItems="start">
        {/* members */}
        <Stack gap="5">
          <Panel overflow="hidden">
            <Flex px="5" py="4" justify="space-between" align="center" borderBottomWidth="1px" borderColor="gray.100">
              <Text fontWeight="800">Members</Text>
              <Text fontSize="xs" color="gray.500">
                {team.admins.length} {team.admins.length === 1 ? 'person' : 'people'}
              </Text>
            </Flex>
            {team.admins.map((a) => (
              <MemberRow
                key={a.id}
                m={a}
                busy={busy}
                onRole={() => {
                  const next: AdminRole = a.role === 'OWNER' ? 'STAFF' : 'OWNER';
                  setConfirm({
                    title: next === 'OWNER' ? `Make ${a.email} an owner?` : `Make ${a.email} staff?`,
                    text:
                      next === 'OWNER'
                        ? 'They will see costs, profit and finance, and can change prices, settings and the team. They are signed out and log in again.'
                        : 'They keep orders only and lose access to costs, prices, settings and the team. They are signed out and log in again.',
                    action: next === 'OWNER' ? 'Make owner' : 'Make staff',
                    run: async () => {
                      await adminApi(`/team/${a.id}`, { method: 'PATCH', body: { role: next } });
                      return `${a.email} is now ${next === 'OWNER' ? 'an owner' : 'staff'}.`;
                    },
                  });
                }}
                onLogout={() =>
                  setConfirm({
                    title: `Sign ${a.email} out everywhere?`,
                    text: 'Every device they use is signed out at once (useful for a lost or shared phone). They can log in again with their password and 2-step code.',
                    action: 'Sign out everywhere',
                    run: async () => {
                      const r = await adminApi<{ endedSessions: number }>(`/team/${a.id}/logout`, { method: 'POST' });
                      return `${a.email} was signed out on ${r.endedSessions} device${r.endedSessions === 1 ? '' : 's'}.`;
                    },
                  })
                }
                onRemove={() =>
                  setConfirm({
                    title: `Remove ${a.email}?`,
                    text: 'They lose access immediately, on every device. To bring them back you send a new invite.',
                    action: 'Remove',
                    danger: true,
                    run: async () => {
                      await adminApi(`/team/${a.id}`, { method: 'DELETE' });
                      return `${a.email} was removed.`;
                    },
                  })
                }
              />
            ))}
          </Panel>

          {team.invites.length > 0 && (
            <Panel overflow="hidden">
              <Flex px="5" py="4" justify="space-between" align="center" borderBottomWidth="1px" borderColor="gray.100">
                <Text fontWeight="800">Pending invites</Text>
                <Text fontSize="xs" color="gray.500">
                  links are shown only once
                </Text>
              </Flex>
              {team.invites.map((i) => {
                const left = daysLeft(i.expiresAt);
                return (
                  <Flex key={i.id} px="5" py="3" gap="3" align="center" borderTopWidth="1px" borderColor="gray.50" _first={{ borderTopWidth: 0 }} wrap="wrap">
                    <Flex w="9" h="9" rounded="full" align="center" justify="center" borderWidth="1.5px" borderStyle="dashed" borderColor="gray.300" color="gray.400" flexShrink={0}>
                      <Clock size={15} />
                    </Flex>
                    <Box flex="1" minW="180px">
                      <HStack gap="2" wrap="wrap">
                        <Text fontSize="sm" fontWeight="600" truncate>
                          {i.email}
                        </Text>
                        <RoleBadge role={i.role} />
                      </HStack>
                      <Text fontSize="xs" color={left <= 1 ? 'orange.600' : 'gray.500'}>
                        {left <= 0 ? 'Link ends today' : `Link ends in ${left} day${left === 1 ? '' : 's'}`}
                        {i.invitedBy ? ` · sent by ${i.invitedBy}` : ''}
                      </Text>
                    </Box>
                    <HStack gap="1">
                      <Button
                        size="xs"
                        variant="ghost"
                        loading={busy === 'invite' && link === null}
                        onClick={() =>
                          setConfirm({
                            title: `New link for ${i.email}?`,
                            text: 'Use this when the first link was lost. The old link stops working and a new one, valid 7 days, is shown for you to send.',
                            action: 'Create new link',
                            run: async () => createLink(i.email, i.role),
                          })
                        }
                      >
                        <RefreshCw size={13} /> New link
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        colorPalette="red"
                        loading={busy === `inv-${i.id}`}
                        onClick={() =>
                          act(`inv-${i.id}`, async () => {
                            await adminApi(`/team/invites/${i.id}`, { method: 'DELETE' });
                            if (link?.email === i.email) setLink(null);
                            return 'Invite cancelled: the link no longer works.';
                          })
                        }
                      >
                        Cancel
                      </Button>
                    </HStack>
                  </Flex>
                );
              })}
            </Panel>
          )}
        </Stack>

        {/* invite */}
        <Box position={{ lg: 'sticky' }} top={{ lg: '6' }}>
          {link ? (
            <Panel p="5" borderColor="teal.200">
              <Flex gap="3" align="center" mb="3">
                <Flex w="9" h="9" rounded="full" bg="green.50" color="green.600" align="center" justify="center" flexShrink={0}>
                  <Check size={18} />
                </Flex>
                <Box minW="0">
                  <Text fontWeight="800">Invite link ready</Text>
                  <Text fontSize="xs" color="gray.500" truncate>
                    for {link.email} · {link.role === 'OWNER' ? 'Owner' : 'Staff'}
                  </Text>
                </Box>
              </Flex>
              <Flex direction="column" align="center" gap="2" mb="4" p="4" rounded="xl" bg="gray.50" borderWidth="1px" borderColor="gray.100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(link.qrSvg)}`} alt={`Invite QR code for ${link.email}`} width={180} height={180} style={{ background: 'white', borderRadius: 8 }} />
                <Text fontSize="xs" color="gray.600" textAlign="center">
                  <b>With them?</b> They scan this with their phone camera to join, no message needed.
                </Text>
              </Flex>
              <Box p="3" bg="gray.50" rounded="md" fontFamily="mono" fontSize="xs" wordBreak="break-all" borderWidth="1px" borderColor="gray.200">
                {link.url}
              </Box>
              <Grid templateColumns="1fr 1fr" gap="2" mt="3">
                <Button size="sm" variant="outline" onClick={copy}>
                  {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy link'}
                </Button>
                <Button asChild size="sm" bg="#25D366" color="white" _hover={{ bg: '#1EBE5A' }}>
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer">
                    <MessageCircle size={15} /> WhatsApp
                  </a>
                </Button>
              </Grid>
              <Text fontSize="xs" color="gray.500" mt="3">
                Send it privately: whoever opens it can create the account. Works once, for 7 days, and is shown only now.
              </Text>
              <Button size="sm" variant="ghost" mt="2" w="full" onClick={() => setLink(null)}>
                <UserPlus size={15} /> Invite someone else
              </Button>
            </Panel>
          ) : (
            <Panel p="5">
              <Flex gap="3" align="center" mb="4">
                <Flex w="9" h="9" rounded="lg" bg="teal.50" color={BRAND_TEAL} align="center" justify="center" flexShrink={0}>
                  <UserPlus size={17} />
                </Flex>
                <Box>
                  <Text fontWeight="800">Invite someone</Text>
                  <Text fontSize="xs" color="gray.500">
                    You get a link to send them yourself
                  </Text>
                </Box>
              </Flex>
              <form onSubmit={invite}>
                <Stack gap="4">
                  <Box>
                    <Text as="span" display="block" fontSize="sm" fontWeight="600" mb="1.5">
                      Their email
                    </Text>
                    <Input type="email" required placeholder="helper@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Their email" />
                    <Text fontSize="xs" color="gray.500" mt="1.5">
                      Their login name. No email is sent.
                    </Text>
                  </Box>
                  <Box role="radiogroup" aria-label="Role">
                    <Text fontSize="sm" fontWeight="600" mb="1.5">
                      What they can do
                    </Text>
                    <Stack gap="2">
                      {ROLES.map((r) => {
                        const on = role === r.role;
                        return (
                          <chakra.button
                            type="button"
                            key={r.role}
                            role="radio"
                            aria-checked={on}
                            onClick={() => setRole(r.role)}
                            textAlign="start"
                            p="3"
                            rounded="lg"
                            borderWidth="1.5px"
                            borderColor={on ? BRAND_TEAL : 'gray.200'}
                            bg={on ? 'teal.50/50' : 'white'}
                            cursor="pointer"
                          >
                            <HStack justify="space-between" mb="1">
                              <HStack gap="2" fontWeight="700" fontSize="sm">
                                <r.icon size={15} /> <Text>{r.name}</Text>
                              </HStack>
                              <Box w="4" h="4" rounded="full" borderWidth={on ? '5px' : '1.5px'} borderColor={on ? BRAND_TEAL : 'gray.300'} />
                            </HStack>
                            <Stack gap="0.5" fontSize="xs">
                              {r.can.map((c) => (
                                <HStack key={c} gap="1.5" color="gray.700">
                                  <Check size={12} color="#2F855A" /> <Text>{c}</Text>
                                </HStack>
                              ))}
                              {r.cannot.map((c) => (
                                <HStack key={c} gap="1.5" color="gray.400">
                                  <X size={12} /> <Text>{c}</Text>
                                </HStack>
                              ))}
                            </Stack>
                          </chakra.button>
                        );
                      })}
                    </Stack>
                  </Box>
                  <Button type="submit" loading={busy === 'invite'} bg={BRAND_TEAL} color="white">
                    <UserPlus size={16} /> Create invite link
                  </Button>
                </Stack>
              </form>
            </Panel>
          )}
          <Text fontSize="xs" color="gray.500" mt="3" px="1">
            After opening the link they choose a password and set up their 2-step code, then they appear under Members.
          </Text>
        </Box>
      </Grid>

      <ConfirmDialog
        c={confirm}
        busy={busy === 'confirm'}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!confirm) return;
          await act('confirm', confirm.run);
          setConfirm(null);
        }}
      />
    </Box>
  );
}

function Stat({ icon: Icon, label, value, sub, warn }: { icon: LucideIcon; label: string; value: number; sub: string; warn?: boolean }) {
  return (
    <Panel p="4">
      <Flex justify="space-between" align="center" mb="2">
        <Text fontSize="sm" color="gray.600" fontWeight="500">
          {label}
        </Text>
        <Flex w="7" h="7" rounded="lg" align="center" justify="center" bg={warn ? 'orange.50' : 'teal.50'} color={warn ? 'orange.600' : BRAND_TEAL}>
          <Icon size={14} />
        </Flex>
      </Flex>
      <Text fontSize="2xl" fontWeight="800" lineHeight="1.1">
        {value}
      </Text>
      <Text fontSize="xs" color={warn ? 'orange.700' : 'gray.500'} mt="1">
        {sub}
      </Text>
    </Panel>
  );
}

function RoleBadge({ role }: { role: AdminRole }) {
  return (
    <Badge size="sm" variant="subtle" colorPalette={role === 'OWNER' ? 'orange' : 'teal'}>
      {role === 'OWNER' ? <Crown size={11} /> : null}
      {role === 'OWNER' ? 'Owner' : 'Staff'}
    </Badge>
  );
}

function MemberRow({ m, busy, onRole, onLogout, onRemove }: { m: Member; busy: string | null; onRole: () => void; onLogout: () => void; onRemove: () => void }) {
  const online = m.devices.length > 0;
  return (
    <Flex px="5" py="4" gap="3" align="center" borderTopWidth="1px" borderColor="gray.50" _first={{ borderTopWidth: 0 }} bg={m.isYou ? 'gray.50/60' : undefined}>
      <Box position="relative" flexShrink={0}>
        <Flex w="10" h="10" rounded="full" color="white" fontWeight="800" align="center" justify="center" style={{ background: avatarColor(m.email) }}>
          {m.email[0]?.toUpperCase()}
        </Flex>
        {online && (
          <Box position="absolute" bottom="0" right="0" w="3" h="3" rounded="full" bg="green.500" borderWidth="2px" borderColor="white" title="Signed in" />
        )}
      </Box>
      <Box flex="1" minW="0">
        <HStack gap="2" wrap="wrap">
          <Text fontWeight="700" fontSize="sm" truncate maxW="100%">
            {m.email}
          </Text>
          {m.isYou && (
            <Badge size="sm" variant="outline">
              you
            </Badge>
          )}
          <RoleBadge role={m.role} />
          {!m.twoStepReady && (
            <Badge size="sm" colorPalette="yellow" variant="subtle">
              <ShieldAlert size={11} /> no 2-step code yet
            </Badge>
          )}
        </HStack>
        <Text fontSize="xs" color="gray.500" mt="0.5">
          Last login {ago(m.lastLoginAt)} · joined {new Date(m.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
        </Text>
        {online && (
          <HStack gap="1.5" mt="1" wrap="wrap">
            {m.devices.slice(0, 3).map((d, i) => (
              <HStack key={i} gap="1" px="2" py="0.5" rounded="full" bg="gray.100" fontSize="2xs" color="gray.700" title={`Signed in ${when(d.since)}`}>
                <Smartphone size={10} /> <Text>{d.device}</Text>
              </HStack>
            ))}
            {m.devices.length > 3 && (
              <Text fontSize="2xs" color="gray.500">
                +{m.devices.length - 3} more
              </Text>
            )}
          </HStack>
        )}
      </Box>
      {!m.isYou && (
        <Menu.Root positioning={{ placement: 'bottom-end' }}>
          <Menu.Trigger asChild>
            <IconButton aria-label={`Actions for ${m.email}`} size="sm" variant="ghost" color="gray.500" loading={busy === 'confirm'}>
              <MoreHorizontal size={18} />
            </IconButton>
          </Menu.Trigger>
          <Portal>
            <Menu.Positioner>
              <Menu.Content minW="220px">
                <Menu.Item value="role" onClick={onRole}>
                  {m.role === 'OWNER' ? <Users size={15} /> : <Crown size={15} />} Make {m.role === 'OWNER' ? 'staff' : 'owner'}
                </Menu.Item>
                <Menu.Item value="logout" onClick={onLogout} disabled={!online}>
                  <LogOut size={15} /> Sign out everywhere
                </Menu.Item>
                <Menu.Separator />
                <Menu.Item value="remove" onClick={onRemove} color="red.600" _hover={{ bg: 'red.50' }}>
                  <Trash2 size={15} /> Remove from team
                </Menu.Item>
              </Menu.Content>
            </Menu.Positioner>
          </Portal>
        </Menu.Root>
      )}
    </Flex>
  );
}

function ConfirmDialog({ c, busy, onClose, onConfirm }: { c: Confirm | null; busy: boolean; onClose: () => void; onConfirm: () => void }) {
  return (
    <Dialog.Root open={!!c} onOpenChange={(e) => !e.open && !busy && onClose()} placement="center" role={c?.danger ? 'alertdialog' : 'dialog'}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner px="4">
          <Dialog.Content rounded="xl" maxW="440px">
            <Dialog.Header>
              <Dialog.Title fontSize="lg" fontWeight="800">
                {c?.title}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text fontSize="sm" color="gray.600">
                {c?.text}
              </Text>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="ghost" onClick={onClose} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={onConfirm} loading={busy} bg={c?.danger ? 'red.600' : BRAND_TEAL} color="white">
                {c?.action}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
