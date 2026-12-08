'use client';

/**
 * "Install the app" button: one tap where the browser allows it (Android, computers),
 * the Add to Home Screen steps on iPhone, nothing once installed.
 */
import { Box, Button, CloseButton, Dialog, Flex, Portal, Stack, Text } from '@chakra-ui/react';
import { Download, PlusSquare, Share } from 'lucide-react';
import { useState } from 'react';
import { BRAND_TEAL } from '@/theme/brand';
import { useInstall } from './AppInstall';

export function InstallButton({ variant }: { variant: 'sidebar' | 'icon' | 'card' }) {
  const { mode, install } = useInstall();
  const [iosHelp, setIosHelp] = useState(false);
  if (!mode) return null;

  const go = () => (mode === 'prompt' ? install() : setIosHelp(true));

  const help = (
    <Dialog.Root open={iosHelp} onOpenChange={(e) => setIosHelp(e.open)} placement="center">
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner px="4">
          <Dialog.Content rounded="2xl" maxW="380px">
            <Dialog.Header>
              <Dialog.Title fontWeight="800">Install on iPhone</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="4" fontSize="sm" color="gray.700">
                <Flex gap="3" align="center">
                  <Step n={1} />
                  <Text>
                    In Safari, tap <Share size={15} style={{ display: 'inline', verticalAlign: '-2px' }} /> <b>Share</b> at the bottom.
                  </Text>
                </Flex>
                <Flex gap="3" align="center">
                  <Step n={2} />
                  <Text>
                    Choose <PlusSquare size={15} style={{ display: 'inline', verticalAlign: '-2px' }} /> <b>Add to Home Screen</b>, then <b>Add</b>.
                  </Text>
                </Flex>
                <Flex gap="3" align="center">
                  <Step n={3} />
                  <Text>
                    Open <b>Imara Admin</b> from your home screen and log in once.
                  </Text>
                </Flex>
              </Stack>
            </Dialog.Body>
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );

  if (variant === 'icon')
    return (
      <>
        <Flex as="button" onClick={go} aria-label="Install the app" title="Install the app" w="8" h="8" rounded="lg" align="center" justify="center" _hover={{ bg: 'whiteAlpha.200' }}>
          <Download size={16} />
        </Flex>
        {help}
      </>
    );

  if (variant === 'sidebar')
    return (
      <>
        <Flex
          as="button"
          onClick={go}
          align="center"
          gap="3"
          w="full"
          px="3"
          py="2.5"
          mb="3"
          rounded="lg"
          bg="whiteAlpha.100"
          color="white"
          fontSize="sm"
          fontWeight="600"
          _hover={{ bg: 'whiteAlpha.200' }}
          cursor="pointer"
          title="Install the admin as an app"
        >
          <Download size={17} />
          <Text>Install the app</Text>
        </Flex>
        {help}
      </>
    );

  return (
    <>
      <Flex gap="3" align="center" p="4" rounded="xl" bg="teal.50" borderWidth="1px" borderColor="teal.100">
        <Flex w="10" h="10" rounded="lg" bg="white" color={BRAND_TEAL} align="center" justify="center" flexShrink={0}>
          <Download size={18} />
        </Flex>
        <Box flex="1" minW="0">
          <Text fontWeight="700" fontSize="sm">
            Install the admin app
          </Text>
          <Text fontSize="xs" color="gray.600">
            Opens like an app, and lets you log in computers by scanning.
          </Text>
        </Box>
        <Button size="sm" bg={BRAND_TEAL} color="white" onClick={go}>
          Install
        </Button>
      </Flex>
      {help}
    </>
  );
}

function Step({ n }: { n: number }) {
  return (
    <Flex w="6" h="6" rounded="full" bg="teal.50" color={BRAND_TEAL} fontSize="xs" fontWeight="800" align="center" justify="center" flexShrink={0}>
      {n}
    </Flex>
  );
}
