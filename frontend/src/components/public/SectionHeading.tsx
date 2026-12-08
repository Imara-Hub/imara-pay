import { Heading, HStack, Stack, Text } from '@chakra-ui/react';
import { Triangle } from './Motifs';

/** Eyebrow (with the logo triangle) + title + subtitle, used at the top of each section. */
export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  dark = false,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  dark?: boolean;
}) {
  return (
    <Stack gap={3} textAlign="center" align="center" maxW="2xl" mx="auto" mb={{ base: 10, md: 14 }}>
      <HStack gap={2}>
        <Triangle size={11} />
        <Text fontSize="sm" fontWeight="bold" letterSpacing="0.12em" textTransform="uppercase" color={dark ? 'accent.300' : 'accent.700'}>
          {eyebrow}
        </Text>
      </HStack>
      <Heading as="h2" fontSize={{ base: '3xl', md: '4xl' }} letterSpacing="-0.03em" lineHeight="1.15" fontWeight="extrabold" color={dark ? 'white' : 'brand.700'}>
        {title}
      </Heading>
      {subtitle && (
        <Text fontSize={{ base: 'md', md: 'lg' }} color={dark ? 'whiteAlpha.800' : 'gray.600'}>
          {subtitle}
        </Text>
      )}
    </Stack>
  );
}
