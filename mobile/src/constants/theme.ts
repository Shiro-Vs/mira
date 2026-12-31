// ============================================================
// MIRA — Sistema de Color (2 capas: Referencia -> Semánticos)
// Dirección: Minimalista cálido, pasteles luminosos y acentos vivos
// ============================================================

export const palette = {
  // Neutros cálidos (papel marfil -> arena -> lino)
  cream50: '#FAF6F1',
  cream100: '#FFFFFF',
  cream200: '#F2EAE1',
  cream300: '#E5D9CC',
  taupe600: '#6E6158',
  espresso900: '#261E19',

  // Neutros oscuros cálidos (carbón espresso -> cacao)
  charcoal950: '#141110',
  charcoal900: '#1E1A18',
  charcoal800: '#2A2421',
  charcoal700: '#3B332E',
  sand400: '#B3A69C',
  ivory50: '#FAF5F0',

  // Acento protagonista: Coral durazno luminoso
  coralLight: '#FF8566',
  coralRich: '#C94B2D',
  peachPastel: '#FFE8DF',
  coralAlphaDark: 'rgba(255, 133, 102, 0.18)',

  // Brillo cálido: Miel / Albaricoque pastel
  honeyLight: '#FFD07B',
  honeyRich: '#B87214',
  honeyPastel: '#FEF2D6',
  honeyAlphaDark: 'rgba(255, 208, 123, 0.16)',

  // Secundario vivo: Menta salvia luminosa
  mintLight: '#7CE6BC',
  mintRich: '#1D8260',
  mintPastel: '#DCF5EC',
  mintSurfaceDark: '#1E352C',
  mintAlphaDark: 'rgba(124, 230, 188, 0.16)',

  // Alerta / grabación: Rosa cálido
  roseLight: '#FF7A8E',
  roseRich: '#C8374E',
  rosePastel: '#FDE2E7',
  roseAlphaDark: 'rgba(255, 122, 142, 0.16)',

  // Colores oficiales de la marca (SVG Mira)
  logoTerracotta: '#A04936',
  logoClay: '#BE8270',
  logoSand: '#CBB4A2',

  // Overlays para cámara y miniaturas de fotos
  scrimSoft: 'rgba(20, 17, 16, 0.30)',
  scrimMedium: 'rgba(20, 17, 16, 0.72)',
  scrimStrong: 'rgba(20, 17, 16, 0.84)',
  glassBorder: 'rgba(250, 245, 240, 0.20)',
  onPhoto: '#FAF5F0',
  onPhotoMuted: 'rgba(250, 245, 240, 0.86)',
  inkDark: '#1A120E',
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
    onPhoto: string;
    onPhotoMuted: string;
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
    onPhoto: palette.onPhoto,
    onPhotoMuted: palette.onPhotoMuted,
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
    onPhoto: palette.onPhoto,
    onPhotoMuted: palette.onPhotoMuted,
  },
  radius: sharedRadius,
  fonts: sharedFonts,
};
