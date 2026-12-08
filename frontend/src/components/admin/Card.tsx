import { Box, Heading } from '@chakra-ui/react';
import type { ReactNode } from 'react';

export function Card({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <Box bg="white" rounded="xl" borderWidth="1px" borderColor="gray.100" p={{ base: '4', md: '5' }}>
      {(title || actions) && (
        <Box display="flex" justifyContent="space-between" alignItems="center" mb="3" gap="3">
          {title && <Heading size="md">{title}</Heading>}
          {actions}
        </Box>
      )}
      {children}
    </Box>
  );
}
