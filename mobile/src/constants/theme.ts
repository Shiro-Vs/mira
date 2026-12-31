// ============================================================
// MIRA — Sistema de Color (2 capas: Referencia -> Semánticos)
// Dirección: Minimalista cálido, pasteles luminosos y acentos vivos
// ============================================================

export const palette = {
  // Neutros claros limpios y luminosos (marfil cálido, sin tinte café)
  cream50: '#FDFBF9',
  cream100: '#FFFFFF',
  cream200: '#F6F1EC',
  cream300: '#EBE3DC',
  taupe600: '#736A65',
  espresso900: '#1E1A18',

  // Neutros oscuros limpios (carbón suave, sin verse marrón)
  charcoal950: '#131214',
  charcoal900: '#1C1A1D',
  charcoal800: '#262328',
  charcoal700: '#353138',
  sand400: '#ABA4AD',
  ivory50: '#FAF8F6',

  // Acento protagonista: Coral durazno vivo y brillante
  coralLight: '#FF7F61',
  coralRich: '#FF6B4A',
  peachPastel: '#FFF0EB',
  coralAlphaDark: 'rgba(255, 127, 97, 0.18)',

  // Brillo cálido: Miel / Ámbar luminoso (contrastado en modo claro)
  honeyLight: '#FFCC66',
  honeyRich: '#B87000',
  honeyPastel: '#FFF4DF',
  honeyAlphaDark: 'rgba(255, 204, 102, 0.16)',

  // Secundario vivo: Menta fresca luminosa
  mintLight: '#6EE7B7',
  mintRich: '#1FA97C',
  mintPastel: '#E3FAF2',
  mintSurfaceDark: '#1A332B',
  mintAlphaDark: 'rgba(110, 231, 183, 0.16)',

  // Alerta / grabación: Rosa coral vivo
  roseLight: '#FF6B81',
  roseRich: '#E54560',
  rosePastel: '#FFE8EC',
  roseAlphaDark: 'rgba(255, 107, 129, 0.16)',

  // Colores oficiales de la marca (SVG Mira)
  logoTerracotta: '#A04936',
  logoClay: '#BE8270',
  logoSand: '#CBB4A2',

  // Colores oficiales del ícono de Google
  googleBlue: '#4285F4',
  googleRed: '#EA4335',
  googleYellow: '#FBBC05',
  googleGreen: '#34A853',

  // Colores identificadores para grupos/espacios (calibrados para íconos blancos nítidos)
  spaceCoral: '#F05A3A',
  spaceHoney: '#D9840A',
  spaceMint: '#168F68',
  spaceSky: '#257FE0',
  spaceLavender: '#7C5CE6',
  spaceRose: '#DF3F6A',

  // Overlays para cámara y visor de fotos
  lightboxBg: '#0B0A0C',
  scrimSoft: 'rgba(19, 18, 20, 0.30)',
  scrimMedium: 'rgba(19, 18, 20, 0.72)',
  scrimStrong: 'rgba(19, 18, 20, 0.84)',
  glassBorder: 'rgba(250, 248, 246, 0.20)',
  onPhoto: '#FAF8F6',
  onPhotoMuted: 'rgba(250, 248, 246, 0.86)',
  inkDark: '#1C1513',
  pureWhite: '#FFFFFF',
} as const;

export interface MiraTheme {
  mode: 'light' | 'dark';
  colors: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    border: string;
    text: string;
    textMuted: string;
    accent: string;
    accentSoft: string;
    onAccent: string;
    highlight: string;
    highlightSoft: string;
    secondary: string;
    secondarySoft: string;
    successSurface: string;
    danger: string;
    dangerSoft: string;
    overlaySoft: string;
    overlayMedium: string;
    overlayStrong: string;
    overlayBorder: string;
    lightboxBg: string;
    onPhoto: string;
    onPhotoMuted: string;
    navBarBg: string;
  };
  radius: {
    sm: number;
    md: number;
    lg: number;
    full: number;
  };
  fonts: {
    regular: string;
    medium: string;
    semibold: string;
    bold: string;
    extrabold: string;
  };
}

const sharedRadius = {
  sm: 10,
  md: 16,
  lg: 24,
  full: 999,
};

const sharedFonts = {
  regular: 'Outfit_400Regular',
  medium: 'Outfit_500Medium',
  semibold: 'Outfit_600SemiBold',
  bold: 'Outfit_700Bold',
  extrabold: 'Outfit_800ExtraBold',
};

export const SPACE_COLOR_OPTIONS = [
  { key: 'coral', label: 'Coral', hex: palette.spaceCoral },
  { key: 'honey', label: 'Miel', hex: palette.spaceHoney },
  { key: 'mint', label: 'Menta', hex: palette.spaceMint },
  { key: 'sky', label: 'Cielo', hex: palette.spaceSky },
  { key: 'lavender', label: 'Lavanda', hex: palette.spaceLavender },
  { key: 'rose', label: 'Rosa', hex: palette.spaceRose },
] as const;

export type SpaceColorKey = (typeof SPACE_COLOR_OPTIONS)[number]['key'];

export const SPACE_ICON_OPTIONS = [
  'heart',
  'sparkles',
  'sunny',
  'moon',
  'cafe',
  'leaf',
  'flame',
  'star',
  'musical-notes',
  'home',
] as const;

export type SpaceIconKey = (typeof SPACE_ICON_OPTIONS)[number];

export const CHALLENGE_ICON_OPTIONS = [
  'camera',
  'cafe',
  'sunny',
  'moon',
  'flame',
  'musical-notes',
  'restaurant',
  'leaf',
  'heart',
  'sparkles',
  'bicycle',
  'airplane',
  'book',
  'paw',
  'barbell',
  'star',
] as const;

export type ChallengeIconKey = (typeof CHALLENGE_ICON_OPTIONS)[number];

export function getChallengeIconName(key?: string | null): ChallengeIconKey {
  if (key && (CHALLENGE_ICON_OPTIONS as readonly string[]).includes(key)) {
    return key as ChallengeIconKey;
  }
  return 'sparkles';
}

export function getSpaceColorHex(key?: string | null): string {
  const found = SPACE_COLOR_OPTIONS.find((c) => c.key === key);
  return found ? found.hex : palette.spaceCoral;
}

export function getSpaceIconName(key?: string | null): SpaceIconKey {
  if (key && (SPACE_ICON_OPTIONS as readonly string[]).includes(key)) {
    return key as SpaceIconKey;
  }
  return 'heart';
}

export const lightTheme: MiraTheme = {
  mode: 'light',
  colors: {
    bg: palette.cream50,
    surface: palette.cream100,
    surfaceAlt: palette.cream200,
    border: palette.cream300,
    text: palette.espresso900,
    textMuted: palette.taupe600,
    accent: palette.coralRich,
    accentSoft: palette.peachPastel,
    onAccent: palette.pureWhite,
    highlight: palette.honeyRich,
    highlightSoft: palette.honeyPastel,
    secondary: palette.mintRich,
    secondarySoft: palette.mintPastel,
    successSurface: palette.mintPastel,
    danger: palette.roseRich,
    dangerSoft: palette.rosePastel,
    overlaySoft: palette.scrimSoft,
    overlayMedium: palette.scrimMedium,
    overlayStrong: palette.scrimStrong,
    overlayBorder: palette.glassBorder,
    lightboxBg: palette.lightboxBg,
    onPhoto: palette.onPhoto,
    onPhotoMuted: palette.onPhotoMuted,
    navBarBg: palette.espresso900,
  },
  radius: sharedRadius,
  fonts: sharedFonts,
};

export const darkTheme: MiraTheme = {
  mode: 'dark',
  colors: {
    bg: palette.charcoal950,
    surface: palette.charcoal900,
    surfaceAlt: palette.charcoal800,
    border: palette.charcoal700,
    text: palette.ivory50,
    textMuted: palette.sand400,
    accent: palette.coralLight,
    accentSoft: palette.coralAlphaDark,
    onAccent: palette.inkDark,
    highlight: palette.honeyLight,
    highlightSoft: palette.honeyAlphaDark,
    secondary: palette.mintLight,
    secondarySoft: palette.mintAlphaDark,
    successSurface: palette.mintSurfaceDark,
    danger: palette.roseLight,
    dangerSoft: palette.roseAlphaDark,
    overlaySoft: palette.scrimSoft,
    overlayMedium: palette.scrimMedium,
    overlayStrong: palette.scrimStrong,
    overlayBorder: palette.glassBorder,
    lightboxBg: palette.lightboxBg,
    onPhoto: palette.onPhoto,
    onPhotoMuted: palette.onPhotoMuted,
    navBarBg: palette.charcoal800,
  },
  radius: sharedRadius,
  fonts: sharedFonts,
};
