'use client';

/**
 * "Log in a computer": the phone's camera reads the QR code shown on a computer's login page,
 * then opens the approve page. Built into the app because on iPhone the installed app does
 * not share its sign-in with Safari (the normal camera app would open Safari).
 */
import { Box, Button, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import jsQR from 'jsqr';
import { Camera, CameraOff, Laptop, QrCode } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BRAND_TEAL } from '@/theme/brand';

type State = 'IDLE' | 'STARTING' | 'SCANNING' | 'FOUND' | 'BLOCKED' | 'NO_CAMERA';

export default function ScanPage() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<State>('IDLE');
  const [wrong, setWrong] = useState(false);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  const start = useCallback(async () => {
    setWrong(false);
    if (!navigator.mediaDevices?.getUserMedia) return setState('NO_CAMERA');
    setState('STARTING');
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      const v = video.current!;
      v.srcObject = stream.current;
      await v.play();
      setState('SCANNING');
    } catch (e) {
      setState((e as DOMException)?.name === 'NotAllowedError' ? 'BLOCKED' : 'NO_CAMERA');
    }
  }, []);

  // read frames about 6 times a second until a code is found
  useEffect(() => {
    if (state !== 'SCANNING') return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const prefix = `${window.location.origin}/admin/approve#`;
    const t = setInterval(() => {
      const v = video.current;
      if (!v || !ctx || v.readyState < 2) return;
      const w = Math.min(640, v.videoWidth);
      const h = Math.round((v.videoHeight / v.videoWidth) * w);
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(v, 0, 0, w, h);
      const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
      if (!code?.data) return;
      if (code.data.startsWith(prefix)) {
        setState('FOUND');
        stop();
        if (navigator.vibrate) navigator.vibrate(60);
        window.location.assign(code.data);
      } else setWrong(true);
    }, 160);
    return () => clearInterval(t);
  }, [state, stop]);

  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  return (
    <Box maxW="520px" mx="auto">
      <Heading size="2xl" fontWeight="800">
        Log in a computer
      </Heading>
      <Text color="gray.600" fontSize="sm" mb="5">
        On the computer, open the admin login, choose <b>Scan with phone</b>, then point your camera at the code.
      </Text>

      <Box position="relative" rounded="2xl" overflow="hidden" bg="gray.900" style={{ aspectRatio: '1 / 1' }}>
        <video ref={video} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', display: state === 'SCANNING' || state === 'FOUND' ? 'block' : 'none' }} />
        {(state === 'SCANNING' || state === 'FOUND') && (
          <Box position="absolute" inset="14%" borderWidth="3px" borderColor={state === 'FOUND' ? 'green.400' : 'whiteAlpha.900'} rounded="2xl" boxShadow="0 0 0 2000px rgba(0,0,0,0.35)" />
        )}
        {state !== 'SCANNING' && state !== 'FOUND' && (
          <Flex position="absolute" inset="0" direction="column" align="center" justify="center" color="white" gap="3" px="8" textAlign="center">
            {state === 'BLOCKED' || state === 'NO_CAMERA' ? <CameraOff size={40} /> : <Camera size={40} />}
            <Text fontWeight="600">
              {state === 'BLOCKED'
                ? 'The camera is blocked for this app.'
                : state === 'NO_CAMERA'
                  ? 'No camera available here.'
                  : state === 'STARTING'
                    ? 'Starting the camera…'
                    : 'Camera off'}
            </Text>
            {state === 'BLOCKED' && (
              <Text fontSize="sm" color="whiteAlpha.800">
                Allow the camera in your phone’s settings for this app (or the browser), then try again.
              </Text>
            )}
            {(state === 'BLOCKED' || state === 'IDLE') && (
              <Button size="sm" bg="white" color="gray.900" onClick={start}>
                Try again
              </Button>
            )}
          </Flex>
        )}
      </Box>

      {wrong && state === 'SCANNING' && (
        <Text mt="3" fontSize="sm" color="orange.700" role="status">
          That QR code isn’t an Imara Pay login code. Scan the one on the admin login page.
        </Text>
      )}
      {state === 'FOUND' && (
        <Text mt="3" fontSize="sm" color="green.700" fontWeight="600" role="status">
          Code found, opening…
        </Text>
      )}

      <Stack mt="6" gap="3" fontSize="sm" color="gray.700">
        <Flex gap="3" align="start">
          <Box color={BRAND_TEAL} pt="0.5">
            <Laptop size={16} />
          </Box>
          <Text>The computer is signed in as you, with your role. You can sign it out later from Team (owners) or by logging out on it.</Text>
        </Flex>
        <Flex gap="3" align="start">
          <Box color={BRAND_TEAL} pt="0.5">
            <QrCode size={16} />
          </Box>
          <Text>Only scan codes on a screen in front of you. A code sent by message could give someone else your access.</Text>
        </Flex>
      </Stack>
    </Box>
  );
}
