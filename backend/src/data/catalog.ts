/**
 * Initial service catalog: loaded into the database by `yarn db:seed` (only what is
 * missing; existing rows are never overwritten). After that, the database is the
 * source of truth (admin "Services editor" later). Also used as-is when the API runs
 * locally without a database, and by the tests.
 *
 * ⚠️ costUsd values are PLACEHOLDERS based on public US list prices.
 *    Replace them with what you actually pay (region, taxes, card fees).
 *    Everything here is SERVER ONLY: costs never leave the backend.
 */
import type { FieldType } from '../contracts/common';
import type { BillingPeriod, LocalizedText, ServiceCategory } from '../contracts/services';

export type CatalogField = {
  key: string;
  label: LocalizedText;
  type: FieldType;
  required: boolean;
  help?: LocalizedText;
};

export type CatalogPlan = {
  id: string;
  name: string;
  period: BillingPeriod;
  costUsd: number; // ⚠️ placeholder — confirm
  marginPct?: number | null;
  minProfitBif?: number | null;
};

export type CatalogService = {
  slug: string;
  name: string;
  brand: string | null;
  category: ServiceCategory;
  description: LocalizedText;
  featured: boolean;
  active: boolean;
  plans: CatalogPlan[];
  fields: CatalogField[];
};

/* ── Reusable checklist fields (never ask for a password!) ─────────────── */

const accountEmail = (service: string): CatalogField => ({
  key: 'account_email',
  label: { fr: `Adresse email de votre compte ${service}`, en: `Email address of your ${service} account` },
  type: 'EMAIL',
  required: true,
  help: {
    fr: 'Celle que vous utilisez pour vous connecter. Nous ne demandons jamais le mot de passe.',
    en: 'The one you use to sign in. We never ask for the password.',
  },
});

const username = (service: string): CatalogField => ({
  key: 'username',
  label: { fr: `Nom d’utilisateur ${service}`, en: `${service} username` },
  type: 'TEXT',
  required: true,
});

const m = (id: string, name: string, costUsd: number): CatalogPlan => ({ id, name, period: 'MONTH', costUsd });
const y = (id: string, name: string, costUsd: number): CatalogPlan => ({ id, name, period: 'YEAR', costUsd });
const once = (id: string, name: string, costUsd: number): CatalogPlan => ({ id, name, period: 'ONE_TIME', costUsd });

/** Game top-ups are sent to the player ID, never to a login. */
const playerId = (game: string): CatalogField => ({
  key: 'player_id',
  label: { fr: `ID joueur ${game}`, en: `${game} player ID` },
  type: 'ID',
  required: true,
  help: { fr: 'Visible dans votre profil de jeu. Aucun mot de passe nécessaire.', en: 'Shown in your game profile. No password needed.' },
});

type Draft = Omit<CatalogService, 'featured' | 'active'>;
const svc = (d: Draft): CatalogService => ({ ...d, featured: false, active: true });

export const CATALOG: CatalogService[] = [
  /* ── Featured ───────────────────────────────────────────────────────── */
  {
    slug: 'chatgpt',
    name: 'ChatGPT',
    brand: 'chatgpt',
    category: 'AI',
    featured: true,
    active: true,
    description: {
      fr: 'L’assistant IA d’OpenAI. Plus pour un usage intensif, Go pour l’essentiel.',
      en: 'OpenAI’s AI assistant. Plus for heavy use, Go for the essentials.',
    },
    plans: [m('chatgpt-go', 'Go', 5), m('chatgpt-plus', 'Plus', 20)],
    fields: [accountEmail('ChatGPT')],
  },
  {
    slug: 'claude',
    name: 'Claude',
    brand: 'claude',
    category: 'AI',
    featured: true,
    active: true,
    description: {
      fr: 'Claude Pro d’Anthropic pour écrire, analyser et coder plus vite.',
      en: 'Anthropic’s Claude Pro to write, analyze and code faster.',
    },
    plans: [m('claude-pro', 'Pro', 20)],
    fields: [accountEmail('Claude')],
  },
  {
    slug: 'netflix',
    name: 'Netflix',
    brand: 'netflix',
    category: 'STREAMING',
    featured: true,
    active: true,
    description: {
      fr: 'Films et séries en illimité, sur votre propre compte.',
      en: 'Unlimited movies and series, on your own account.',
    },
    plans: [m('netflix-standard', 'Standard', 17.99), m('netflix-premium', 'Premium', 24.99)],
    fields: [accountEmail('Netflix')],
  },
  {
    slug: 'spotify',
    name: 'Spotify',
    brand: 'spotify',
    category: 'MUSIC',
    featured: true,
    active: true,
    description: {
      fr: 'Musique et podcasts sans pub avec Spotify Premium.',
      en: 'Ad-free music and podcasts with Spotify Premium.',
    },
    plans: [m('spotify-individual', 'Premium Individual', 11.99), m('spotify-duo', 'Premium Duo', 16.99), m('spotify-family', 'Premium Family', 19.99)],
    fields: [accountEmail('Spotify')],
  },

  /* ── More services ──────────────────────────────────────────────────── */
  {
    slug: 'gemini',
    name: 'Google Gemini',
    brand: 'gemini',
    category: 'AI',
    featured: false,
    active: true,
    description: { fr: 'Google AI Pro : Gemini avancé et 2 To de stockage.', en: 'Google AI Pro: advanced Gemini and 2 TB storage.' },
    plans: [m('gemini-pro', 'AI Pro', 19.99)],
    fields: [accountEmail('Google')],
  },
  {
    slug: 'perplexity',
    name: 'Perplexity',
    brand: 'perplexity',
    category: 'AI',
    featured: false,
    active: true,
    description: { fr: 'Le moteur de recherche IA, version Pro.', en: 'The AI answer engine, Pro version.' },
    plans: [m('perplexity-pro', 'Pro', 20)],
    fields: [accountEmail('Perplexity')],
  },
  {
    slug: 'cursor',
    name: 'Cursor',
    brand: 'cursor',
    category: 'AI',
    featured: false,
    active: true,
    description: { fr: 'L’éditeur de code avec IA, version Pro.', en: 'The AI code editor, Pro version.' },
    plans: [m('cursor-pro', 'Pro', 20)],
    fields: [accountEmail('Cursor')],
  },
  {
    slug: 'github-copilot',
    name: 'GitHub Copilot',
    brand: 'copilot',
    category: 'AI',
    featured: false,
    active: true,
    description: { fr: 'L’assistant de code IA de GitHub.', en: 'GitHub’s AI pair programmer.' },
    plans: [m('copilot-pro', 'Pro', 10)],
    fields: [username('GitHub')],
  },
  {
    slug: 'youtube-premium',
    name: 'YouTube Premium',
    brand: 'youtube',
    category: 'STREAMING',
    featured: false,
    active: true,
    description: { fr: 'YouTube sans pub, en arrière-plan et hors ligne.', en: 'YouTube ad-free, in the background and offline.' },
    plans: [m('youtube-individual', 'Individual', 13.99), m('youtube-family', 'Family', 22.99)],
    fields: [accountEmail('Google')],
  },
  {
    slug: 'apple-music',
    name: 'Apple Music',
    brand: 'applemusic',
    category: 'MUSIC',
    featured: false,
    active: true,
    description: { fr: 'Plus de 100 millions de titres, sans pub.', en: 'Over 100 million songs, ad-free.' },
    plans: [m('applemusic-individual', 'Individual', 10.99), m('applemusic-family', 'Family', 16.99)],
    fields: [accountEmail('Apple')],
  },
  {
    slug: 'deezer',
    name: 'Deezer',
    brand: 'deezer',
    category: 'MUSIC',
    featured: false,
    active: true,
    description: { fr: 'Musique en illimité avec Deezer Premium.', en: 'Unlimited music with Deezer Premium.' },
    plans: [m('deezer-premium', 'Premium', 11.99)],
    fields: [accountEmail('Deezer')],
  },
  {
    slug: 'icloud',
    name: 'iCloud+',
    brand: 'icloud',
    category: 'PRODUCTIVITY',
    featured: false,
    active: true,
    description: { fr: 'Plus de stockage pour vos photos et sauvegardes.', en: 'More storage for your photos and backups.' },
    plans: [m('icloud-50', '50 Go', 0.99), m('icloud-200', '200 Go', 2.99), m('icloud-2tb', '2 To', 9.99)],
    fields: [accountEmail('Apple')],
  },
  {
    slug: 'notion',
    name: 'Notion',
    brand: 'notion',
    category: 'PRODUCTIVITY',
    featured: false,
    active: true,
    description: { fr: 'Notes, projets et wiki, formule Plus.', en: 'Notes, projects and wiki, Plus plan.' },
    plans: [m('notion-plus', 'Plus', 12)],
    fields: [accountEmail('Notion')],
  },
  {
    slug: 'grammarly',
    name: 'Grammarly',
    brand: 'grammarly',
    category: 'PRODUCTIVITY',
    featured: false,
    active: true,
    description: { fr: 'Corrigez et améliorez vos textes en anglais.', en: 'Fix and improve your English writing.' },
    plans: [m('grammarly-pro', 'Pro', 30)],
    fields: [accountEmail('Grammarly')],
  },
  {
    slug: 'zoom',
    name: 'Zoom',
    brand: 'zoom',
    category: 'PRODUCTIVITY',
    featured: false,
    active: true,
    description: { fr: 'Réunions plus longues et enregistrement cloud.', en: 'Longer meetings and cloud recording.' },
    plans: [m('zoom-pro', 'Pro', 15.99)],
    fields: [accountEmail('Zoom')],
  },
  {
    slug: 'duolingo',
    name: 'Duolingo',
    brand: 'duolingo',
    category: 'PRODUCTIVITY',
    featured: false,
    active: true,
    description: { fr: 'Apprenez les langues sans pub avec Super.', en: 'Learn languages ad-free with Super.' },
    plans: [m('duolingo-super', 'Super', 12.99)],
    fields: [username('Duolingo')],
  },
  {
    slug: 'telegram-premium',
    name: 'Telegram Premium',
    brand: 'telegram',
    category: 'PRODUCTIVITY',
    featured: false,
    active: true,
    description: { fr: 'Fichiers plus lourds, transcription et plus.', en: 'Bigger uploads, transcription and more.' },
    plans: [m('telegram-premium', 'Premium', 4.99)],
    fields: [username('Telegram')],
  },
  {
    slug: 'playstation-plus',
    name: 'PlayStation Plus',
    brand: 'playstation',
    category: 'GAMING',
    featured: false,
    active: true,
    description: { fr: 'Jeu en ligne et jeux mensuels.', en: 'Online play and monthly games.' },
    plans: [m('psplus-essential', 'Essential', 9.99), m('psplus-extra', 'Extra', 14.99), m('psplus-premium', 'Premium', 17.99)],
    fields: [accountEmail('PlayStation')],
  },
  {
    slug: 'steam',
    name: 'Steam',
    brand: 'steam',
    category: 'GAMING',
    featured: false,
    active: true,
    description: { fr: 'Rechargez votre portefeuille Steam.', en: 'Top up your Steam wallet.' },
    plans: [
      { id: 'steam-10', name: 'Wallet $10', period: 'ONE_TIME', costUsd: 10 },
      { id: 'steam-20', name: 'Wallet $20', period: 'ONE_TIME', costUsd: 20 },
      { id: 'steam-50', name: 'Wallet $50', period: 'ONE_TIME', costUsd: 50 },
    ],
    fields: [username('Steam')],
  },

  /* ── Gaming ─────────────────────────────────────────────────────────── */
  svc({
    slug: 'xbox-game-pass',
    name: 'Xbox Game Pass',
    brand: 'xbox',
    category: 'GAMING',
    description: { fr: 'Des centaines de jeux sur console et PC avec Game Pass.', en: 'Hundreds of games on console and PC with Game Pass.' },
    plans: [m('gamepass-core', 'Core', 9.99), m('gamepass-ultimate', 'Ultimate', 19.99)],
    fields: [accountEmail('Xbox / Microsoft')],
  }),
  svc({
    slug: 'nintendo-switch-online',
    name: 'Nintendo Switch Online',
    brand: 'nintendo',
    category: 'GAMING',
    description: { fr: 'Jeu en ligne et jeux classiques sur Nintendo Switch.', en: 'Online play and classic games on Nintendo Switch.' },
    plans: [y('nso-individual', 'Individual', 19.99), y('nso-family', 'Family', 34.99)],
    fields: [accountEmail('Nintendo')],
  }),
  svc({
    slug: 'roblox',
    name: 'Roblox (Robux)',
    brand: 'roblox',
    category: 'GAMING',
    description: { fr: 'Rechargez des Robux sur votre compte Roblox.', en: 'Top up Robux on your Roblox account.' },
    plans: [once('robux-400', '400 Robux', 4.99), once('robux-800', '800 Robux', 9.99), once('robux-1700', '1 700 Robux', 19.99)],
    fields: [username('Roblox')],
  }),
  svc({
    slug: 'fortnite',
    name: 'Fortnite (V-Bucks)',
    brand: 'fortnite',
    category: 'GAMING',
    description: { fr: 'Des V-Bucks pour skins, Battle Pass et plus.', en: 'V-Bucks for skins, the Battle Pass and more.' },
    plans: [once('vbucks-1000', '1 000 V-Bucks', 8.99), once('vbucks-2800', '2 800 V-Bucks', 22.99)],
    fields: [accountEmail('Epic Games')],
  }),
  svc({
    slug: 'pubg-mobile',
    name: 'PUBG Mobile (UC)',
    brand: 'pubg',
    category: 'GAMING',
    description: { fr: 'Rechargez des UC directement sur votre ID joueur.', en: 'Top up UC straight to your player ID.' },
    plans: [once('uc-325', '325 UC', 4.99), once('uc-660', '660 UC', 9.99), once('uc-1800', '1 800 UC', 24.99)],
    fields: [playerId('PUBG Mobile')],
  }),
  svc({
    slug: 'valorant',
    name: 'Valorant Points',
    brand: 'valorant',
    category: 'GAMING',
    description: { fr: 'Des VP pour skins et Battle Pass Valorant.', en: 'VP for Valorant skins and the Battle Pass.' },
    plans: [once('vp-475', '475 VP', 4.99), once('vp-1000', '1 000 VP', 9.99)],
    fields: [username('Riot ID')],
  }),
  svc({
    slug: 'discord-nitro',
    name: 'Discord Nitro',
    brand: 'discord',
    category: 'GAMING',
    description: { fr: 'Emojis, uploads plus lourds et streaming HD sur Discord.', en: 'Emojis, bigger uploads and HD streaming on Discord.' },
    plans: [m('nitro-basic', 'Nitro Basic', 2.99), m('nitro', 'Nitro', 9.99)],
    fields: [username('Discord')],
  }),

  /* ── Creative ───────────────────────────────────────────────────────── */
  svc({
    slug: 'canva-pro',
    name: 'Canva Pro',
    brand: 'canva',
    category: 'CREATIVE',
    description: { fr: 'Designs, vidéos et posts réseaux sociaux sans limites.', en: 'Designs, videos and social posts without limits.' },
    plans: [m('canva-pro', 'Pro', 15)],
    fields: [accountEmail('Canva')],
  }),
  svc({
    slug: 'figma',
    name: 'Figma',
    brand: 'figma',
    category: 'CREATIVE',
    description: { fr: 'Le design d’interfaces en équipe, formule Professional.', en: 'Collaborative interface design, Professional plan.' },
    plans: [m('figma-pro', 'Professional', 16)],
    fields: [accountEmail('Figma')],
  }),
  svc({
    slug: 'capcut-pro',
    name: 'CapCut Pro',
    brand: 'capcut',
    category: 'CREATIVE',
    description: { fr: 'Montage vidéo avancé, effets et sans filigrane.', en: 'Advanced video editing, effects and no watermark.' },
    plans: [m('capcut-pro', 'Pro', 9.99)],
    fields: [accountEmail('CapCut')],
  }),
  svc({
    slug: 'freepik',
    name: 'Freepik Premium',
    brand: 'freepik',
    category: 'PRODUCTIVITY',
    description: { fr: 'Images, vecteurs et icônes premium en illimité.', en: 'Unlimited premium images, vectors and icons.' },
    plans: [m('freepik-premium', 'Premium', 12)],
    fields: [accountEmail('Freepik')],
  }),
  svc({
    slug: 'envato-elements',
    name: 'Envato Elements',
    brand: 'envato',
    category: 'CREATIVE',
    description: { fr: 'Templates, musiques, vidéos et polices en illimité.', en: 'Unlimited templates, music, video and fonts.' },
    plans: [m('envato-individual', 'Individual', 16.5)],
    fields: [accountEmail('Envato')],
  }),
  svc({
    slug: 'elevenlabs',
    name: 'ElevenLabs',
    brand: 'elevenlabs',
    category: 'AI',
    description: { fr: 'Voix IA réalistes pour vos vidéos et podcasts.', en: 'Realistic AI voices for your videos and podcasts.' },
    plans: [m('elevenlabs-starter', 'Starter', 5), m('elevenlabs-creator', 'Creator', 22)],
    fields: [accountEmail('ElevenLabs')],
  }),

  /* ── Adobe (productivity) ───────────────────────────────────────────── */
  svc({
    slug: 'adobe-creative-cloud',
    name: 'Adobe Creative Cloud',
    brand: 'adobe',
    category: 'PRODUCTIVITY',
    description: { fr: "Plus de 20 apps Adobe : Photoshop, Illustrator, Premiere Pro, Acrobat…", en: "20+ Adobe apps: Photoshop, Illustrator, Premiere Pro, Acrobat…" },
    plans: [m('adobe-photography', 'Photography', 19.99), m('adobe-all', 'All Apps', 59.99)],
    fields: [accountEmail('Adobe')],
  }),
  svc({
    slug: 'adobe-photoshop',
    name: 'Adobe Photoshop',
    brand: 'photoshop',
    category: 'PRODUCTIVITY',
    description: { fr: "Retouche photo et création graphique.", en: "Photo editing and graphic design." },
    plans: [m('photoshop', 'Photoshop', 22.99)],
    fields: [accountEmail('Adobe')],
  }),
  svc({
    slug: 'adobe-illustrator',
    name: 'Adobe Illustrator',
    brand: 'illustrator',
    category: 'PRODUCTIVITY',
    description: { fr: "Logos, illustrations et graphismes vectoriels.", en: "Logos, illustrations and vector graphics." },
    plans: [m('illustrator', 'Illustrator', 22.99)],
    fields: [accountEmail('Adobe')],
  }),
  svc({
    slug: 'adobe-premiere-pro',
    name: 'Adobe Premiere Pro',
    brand: 'premiere',
    category: 'PRODUCTIVITY',
    description: { fr: "Montage vidéo professionnel.", en: "Professional video editing." },
    plans: [m('premiere', 'Premiere Pro', 22.99)],
    fields: [accountEmail('Adobe')],
  }),
  svc({
    slug: 'adobe-after-effects',
    name: 'Adobe After Effects',
    brand: 'aftereffects',
    category: 'PRODUCTIVITY',
    description: { fr: "Animation et effets visuels pour vos vidéos.", en: "Motion graphics and visual effects for your videos." },
    plans: [m('aftereffects', 'After Effects', 22.99)],
    fields: [accountEmail('Adobe')],
  }),
  svc({
    slug: 'adobe-lightroom',
    name: 'Adobe Lightroom',
    brand: 'lightroom',
    category: 'PRODUCTIVITY',
    description: { fr: "Retouchez et organisez vos photos, sur mobile et PC.", en: "Edit and organize your photos, on mobile and PC." },
    plans: [m('lightroom', 'Lightroom 1 To', 11.99)],
    fields: [accountEmail('Adobe')],
  }),
  svc({
    slug: 'adobe-indesign',
    name: 'Adobe InDesign',
    brand: 'indesign',
    category: 'PRODUCTIVITY',
    description: { fr: "Mise en page de magazines, livres et brochures.", en: "Layout for magazines, books and brochures." },
    plans: [m('indesign', 'InDesign', 22.99)],
    fields: [accountEmail('Adobe')],
  }),
  svc({
    slug: 'adobe-acrobat',
    name: 'Adobe Acrobat Pro',
    brand: 'adobe',
    category: 'PRODUCTIVITY',
    description: { fr: "Créez, modifiez et signez vos PDF.", en: "Create, edit and sign your PDFs." },
    plans: [m('acrobat-pro', 'Pro', 19.99)],
    fields: [accountEmail('Adobe')],
  }),
  svc({
    slug: 'adobe-express',
    name: 'Adobe Express Premium',
    brand: 'adobeexpress',
    category: 'PRODUCTIVITY',
    description: { fr: "Visuels, vidéos courtes et posts en quelques minutes.", en: "Graphics, short videos and posts in minutes." },
    plans: [m('express-premium', 'Premium', 9.99)],
    fields: [accountEmail('Adobe')],
  }),

  /* ── More AI ────────────────────────────────────────────────────────── */
  svc({
    slug: 'higgsfield',
    name: 'Higgsfield AI',
    brand: 'higgsfield',
    category: 'AI',
    description: { fr: "Vidéos et images IA aux mouvements de caméra cinématiques.", en: "AI videos and images with cinematic camera moves." },
    plans: [m('higgsfield-basic', 'Basic', 9), m('higgsfield-pro', 'Pro', 29), m('higgsfield-ultimate', 'Ultimate', 49)],
    fields: [accountEmail('Higgsfield')],
  }),
  svc({
    slug: 'midjourney',
    name: 'Midjourney',
    brand: 'midjourney',
    category: 'AI',
    description: { fr: "Génération d’images IA de très haute qualité.", en: "Top-quality AI image generation." },
    plans: [m('midjourney-basic', 'Basic', 10), m('midjourney-standard', 'Standard', 30)],
    fields: [accountEmail('Midjourney')],
  }),
  svc({
    slug: 'runway',
    name: 'Runway',
    brand: 'runway',
    category: 'AI',
    description: { fr: "Création et montage vidéo par IA.", en: "AI video creation and editing." },
    plans: [m('runway-standard', 'Standard', 15), m('runway-pro', 'Pro', 35)],
    fields: [accountEmail('Runway')],
  }),
  svc({
    slug: 'kling-ai',
    name: 'Kling AI',
    brand: 'kling',
    category: 'AI',
    description: { fr: "Vidéos IA réalistes à partir de texte ou d’images.", en: "Realistic AI videos from text or images." },
    plans: [m('kling-standard', 'Standard', 10), m('kling-pro', 'Pro', 37)],
    fields: [accountEmail('Kling')],
  }),
  svc({
    slug: 'suno',
    name: 'Suno',
    brand: 'suno',
    category: 'AI',
    description: { fr: "Créez des chansons complètes avec l’IA.", en: "Create full songs with AI." },
    plans: [m('suno-pro', 'Pro', 10), m('suno-premier', 'Premier', 30)],
    fields: [accountEmail('Suno')],
  }),
  svc({
    slug: 'leonardo-ai',
    name: 'Leonardo.Ai',
    brand: 'leonardo',
    category: 'AI',
    description: { fr: "Images et assets IA pour vos projets créatifs.", en: "AI images and assets for creative projects." },
    plans: [m('leonardo-apprentice', 'Apprentice', 12), m('leonardo-artisan', 'Artisan', 30)],
    fields: [accountEmail('Leonardo')],
  }),
  svc({
    slug: 'heygen',
    name: 'HeyGen',
    brand: 'heygen',
    category: 'AI',
    description: { fr: "Avatars et vidéos parlantes générés par IA.", en: "AI-generated avatars and talking videos." },
    plans: [m('heygen-creator', 'Creator', 29)],
    fields: [accountEmail('HeyGen')],
  }),
  svc({
    slug: 'supergrok',
    name: 'SuperGrok',
    brand: 'grok',
    category: 'AI',
    description: { fr: "Grok, l’assistant IA de xAI, version avancée.", en: "Grok, xAI’s assistant, advanced version." },
    plans: [m('supergrok', 'SuperGrok', 30)],
    fields: [accountEmail('Grok / X')],
  }),
  svc({
    slug: 'mistral-le-chat',
    name: 'Mistral Le Chat Pro',
    brand: 'mistral',
    category: 'AI',
    description: { fr: "L’assistant IA européen de Mistral AI.", en: "Mistral AI’s European AI assistant." },
    plans: [m('lechat-pro', 'Pro', 14.99)],
    fields: [accountEmail('Mistral')],
  }),
  svc({
    slug: 'lovable',
    name: 'Lovable',
    brand: 'lovable',
    category: 'AI',
    description: { fr: "Créez des sites et apps en décrivant votre idée.", en: "Build sites and apps by describing your idea." },
    plans: [m('lovable-pro', 'Pro', 25)],
    fields: [accountEmail('Lovable')],
  }),
  svc({
    slug: 'replit',
    name: 'Replit Core',
    brand: 'replit',
    category: 'AI',
    description: { fr: "Codez et publiez des apps avec l’agent IA de Replit.", en: "Code and ship apps with Replit’s AI agent." },
    plans: [m('replit-core', 'Core', 25)],
    fields: [accountEmail('Replit')],
  }),
  svc({
    slug: 'v0',
    name: 'v0 by Vercel',
    brand: 'v0',
    category: 'AI',
    description: { fr: "Générez des interfaces web avec l’IA.", en: "Generate web interfaces with AI." },
    plans: [m('v0-premium', 'Premium', 20)],
    fields: [accountEmail('Vercel')],
  }),
  svc({
    slug: 'windsurf',
    name: 'Windsurf',
    brand: 'windsurf',
    category: 'AI',
    description: { fr: "L’éditeur de code avec agent IA.", en: "The code editor with an AI agent." },
    plans: [m('windsurf-pro', 'Pro', 15)],
    fields: [accountEmail('Windsurf')],
  }),
  svc({
    slug: 'hugging-face',
    name: 'Hugging Face Pro',
    brand: 'huggingface',
    category: 'AI',
    description: { fr: "Plus de quotas et de calcul sur Hugging Face.", en: "More quota and compute on Hugging Face." },
    plans: [m('hf-pro', 'Pro', 9)],
    fields: [accountEmail('Hugging Face')],
  }),

  /* ── More streaming & productivity ──────────────────────────────────── */
  svc({
    slug: 'crunchyroll',
    name: 'Crunchyroll',
    brand: 'crunchyroll',
    category: 'STREAMING',
    description: { fr: 'Les animés en simulcast, sans pub.', en: 'Anime in simulcast, ad-free.' },
    plans: [m('crunchyroll-fan', 'Fan', 7.99), m('crunchyroll-mega', 'Mega Fan', 11.99)],
    fields: [accountEmail('Crunchyroll')],
  }),
  svc({
    slug: 'apple-tv',
    name: 'Apple TV+',
    brand: 'appletv',
    category: 'STREAMING',
    description: { fr: 'Les séries et films originaux d’Apple.', en: 'Apple’s original series and films.' },
    plans: [m('appletv', 'Apple TV+', 9.99)],
    fields: [accountEmail('Apple')],
  }),
  svc({
    slug: 'disney-plus',
    name: 'Disney+',
    brand: 'disneyplus',
    category: 'STREAMING',
    description: { fr: 'Disney, Pixar, Marvel, Star Wars et National Geographic.', en: 'Disney, Pixar, Marvel, Star Wars and National Geographic.' },
    plans: [m('disney-standard', 'Standard', 9.99), m('disney-premium', 'Premium', 15.99)],
    fields: [accountEmail('Disney+')],
  }),
  svc({
    slug: 'microsoft-365',
    name: 'Microsoft 365',
    brand: 'microsoft365',
    category: 'PRODUCTIVITY',
    description: { fr: 'Word, Excel, PowerPoint, Outlook et 1 To OneDrive.', en: 'Word, Excel, PowerPoint, Outlook and 1 TB of OneDrive.' },
    plans: [y('m365-personal', 'Personal', 99.99), y('m365-family', 'Family', 129.99)],
    fields: [accountEmail('Microsoft')],
  }),
  svc({
    slug: 'nordvpn',
    name: 'NordVPN',
    brand: 'nordvpn',
    category: 'PRODUCTIVITY',
    description: { fr: 'Navigation privée et sécurisée sur tous vos appareils.', en: 'Private, secure browsing on all your devices.' },
    plans: [m('nordvpn-monthly', 'Basic', 12.99)],
    fields: [accountEmail('NordVPN')],
  }),
  svc({
    slug: 'dropbox',
    name: 'Dropbox Plus',
    brand: 'dropbox',
    category: 'PRODUCTIVITY',
    description: { fr: '2 To de stockage pour vos fichiers et sauvegardes.', en: '2 TB of storage for your files and backups.' },
    plans: [m('dropbox-plus', 'Plus', 11.99)],
    fields: [accountEmail('Dropbox')],
  }),
  svc({
    slug: 'coursera-plus',
    name: 'Coursera Plus',
    brand: 'coursera',
    category: 'PRODUCTIVITY',
    description: { fr: 'Des milliers de cours et certificats en ligne.', en: 'Thousands of online courses and certificates.' },
    plans: [m('coursera-plus', 'Plus', 59)],
    fields: [accountEmail('Coursera')],
  }),

  /* ── Quote on request ───────────────────────────────────────────────── */
  {
    slug: 'other',
    name: 'Autre service',
    brand: null,
    category: 'OTHER',
    featured: true,
    active: true,
    description: {
      fr: 'Une autre application ou un achat intégré ? Décrivez-le, nous vous envoyons le prix.',
      en: 'Another app or an in-app purchase? Describe it and we’ll send you the price.',
    },
    plans: [],
    fields: [
      {
        key: 'request',
        label: { fr: 'Quel service ou achat souhaitez-vous ?', en: 'Which service or purchase do you need?' },
        type: 'TEXT',
        required: true,
        help: { fr: 'Nom de l’application, formule, lien…', en: 'App name, plan, link…' },
      },
    ],
  },
];
