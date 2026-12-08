import { Box, Button, Container, Heading, Stack, Text } from "@chakra-ui/react";
import { getTranslations } from "next-intl/server";
import { whatsappUrl } from "@/lib/catalog";
import { WhatsAppLogo } from "./WhatsAppLogo";
import { Arc, Triangle } from "./Motifs";

/** Closing call to action in the logo's teal → orange direction. */
export async function CtaBanner() {
  const t = await getTranslations("cta");

  return (
    <Box as="section" bg="white" py={{ base: 10, md: 16 }}>
      <Box
        position="relative"
        overflow="hidden"
        py={{ base: 16, md: 24 }}
        color="white"
        style={{
          background:
            "linear-gradient(135deg, #0C5856 0%, #0a4846 45%, #5c6d3e 75%, #F7931E 120%)",
        }}
      >
        <Arc
          position="absolute"
          top="-30px"
          left="-5%"
          w="70%"
          h="200px"
          color="whiteAlpha.100"
        />
        <Triangle
          size={70}
          color="accent.500"
          position="absolute"
          right={{ base: 4, md: 16 }}
          bottom={{ base: 4, md: 12 }}
          opacity={0.9}
        />
        <Container maxW="6xl" position="relative">
          <Stack
            gap={5}
            align={{ base: "flex-start", md: "center" }}
            textAlign={{ base: "left", md: "center" }}
          >
            <Heading
              as="h2"
              fontSize={{ base: "3xl", md: "4xl" }}
              letterSpacing="-0.03em"
              fontWeight="extrabold"
            >
              {t("title")}
            </Heading>
            <Text
              color="whiteAlpha.900"
              fontSize={{ base: "md", md: "lg" }}
              maxW="xl"
            >
              {t("subtitle")}
            </Text>
            <Button
              asChild
              size="xl"
              rounded="full"
              colorPalette="accent"
              fontWeight="bold"
              px={8}
            >
              <a
                href={whatsappUrl(t("whatsappText"))}
                target="_blank"
                rel="noopener noreferrer"
              >
                <WhatsAppLogo size={20} /> {t("button")}
              </a>
            </Button>
          </Stack>
        </Container>
      </Box>
    </Box>
  );
}
