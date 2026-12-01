export const COLORS = {
  // Exact Hajri reference palette (hajri-design-reference.html)
  primary: '#102F63',
  primaryDark: '#0A2250',
  primaryPressed: '#0A2250',
  marigold: '#FFB627',
  marigoldEdge: '#C98600',
  marigoldPressed: '#EFA30C',

  // Header & decorative ink-blue surfaces
  headerBtnBg: '#17396F',
  headerBtnBorder: '#4A69A0',
  headerRing: '#4A69A0',
  headerDeepRing: '#1C427F',
  ringTrack: '#2F4F89',
  slipBackBlue: '#2A4B85',

  // Backgrounds & cards
  background: '#EEF2FA',
  page: '#EEF2FA',
  surface: '#FFFFFF',
  surfaceElevated: '#F4F6FB',
  slipBg: '#FFFDF8',
  inputBg: '#F4F6FB',

  // Text
  ink: '#101A2E',
  secondaryInk: '#4B5873',
  mutedInk: '#4B5873',
  placeholderInk: '#5F6B80',
  slipMutedInk: '#525E73',
  textOnBlue: '#FFFFFF',
  textOnBlueMuted: '#C6D4EE',

  // Attendance status inks & tints
  present: '#14532D',
  presentStamp: '#1E6B3C',
  half: '#6E4100',
  absent: '#8A1F15',
  paidLeave: '#1D4A8C',
  holiday: '#3D485E',
  whatsapp: '#14532D',

  presentTint: '#DDF0E2',
  halfTint: '#FFEBC2',
  absentTint: '#FBDAD4',
  paidLeaveTint: '#DCE6FA',
  holidayTint: '#E3E7EF',

  // Borders, tracks & control states
  border: '#D3DBEA',
  inputBorder: '#DCE3F0',
  outlineBorder: '#C3CEE3',
  borderStrong: '#A9B4C9',
  dangerBorder: '#E2ABA3',
  disabledBg: '#DDE2EC',
  mutedBtnBg: '#F6F8FC',
  mutedBtnBorder: '#DCE2EE',
  paymentTrack: '#DDE3F0',
  track: '#DDE3F0',
  rowAlt: '#F4F6FB',
  primaryTint: '#DCE6FA',
  undoBg: '#101A2E',
  googleBorder: '#747775',
  googleText: '#1F1F1F',
  backdrop: 'rgba(16, 26, 46, 0.52)',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const RADIUS = 14;

export const RADII = {
  xs: 6,
  sm: 12,
  md: 14,
  lg: 18,
  card: 18,
  pill: 12,
  nav: 20,
  sheet: 32,
  slip: 20,
  badge: 10,
};

export const SHADOW = {
  card: {
    shadowColor: '#102F63',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 3,
  },
  buttonPrimary: {
    shadowColor: '#102F63',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 4,
  },
  buttonPressed: {
    shadowColor: '#102F63',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 1,
  },
  receipt: {
    shadowColor: '#102F63',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 5,
  },
  segmentActive: {
    shadowColor: '#102F63',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 2,
  },
  floating: {
    shadowColor: '#030C20',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
    elevation: 6,
  },
};

export const TOUCH = {
  minTarget: 48,
  mainButton: 56,
  googleButton: 52,
  field: 64,
};

export const TYPE = {
  micro: 12,
  small: 14,
  caption: 14,
  label: 15,
  body: 17,
  workerName: 21,
  title: 21,
  headerTitle: 28,
  heading: 28,
  headline: 40,
  money: 48,
  moneyLarge: 72,
  dateHero: 108,
};

export function getScaledType(textSize = 'normal') {
  if (textSize === 'large') {
    return {
      micro: 13,
      small: 16,
      caption: 16,
      label: 17,
      body: 19,
      workerName: 23,
      title: 23,
      headerTitle: 30,
      heading: 30,
      headline: 42,
      money: 52,
      moneyLarge: 76,
      dateHero: 112,
    };
  }
  return TYPE;
}

export function getLineHeight(fontSize, language = 'en') {
  if (language === 'hi' || language === 'gu') {
    return Math.ceil(fontSize * 1.42);
  }
  if (fontSize >= 72) return Math.ceil(fontSize * 1.06);
  if (fontSize >= 36) return Math.ceil(fontSize * 1.12);
  return Math.ceil(fontSize * 1.28);
}

export const TABULAR_NUMS = {
  fontVariant: ['tabular-nums'],
};

export function getFonts(language = 'en') {
  if (language === 'hi') {
    return {
      regular: 'AnekDevanagari_400Regular',
      medium: 'AnekDevanagari_500Medium',
      semiBold: 'AnekDevanagari_600SemiBold',
      bold: 'AnekDevanagari_700Bold',
      extraBold: 'AnekDevanagari_800ExtraBold',
    };
  }
  if (language === 'gu') {
    return {
      regular: 'AnekGujarati_400Regular',
      medium: 'AnekGujarati_500Medium',
      semiBold: 'AnekGujarati_600SemiBold',
      bold: 'AnekGujarati_700Bold',
      extraBold: 'AnekGujarati_800ExtraBold',
    };
  }
  return {
    regular: 'AnekLatin_400Regular',
    medium: 'AnekLatin_500Medium',
    semiBold: 'AnekLatin_600SemiBold',
    bold: 'AnekLatin_700Bold',
    extraBold: 'AnekLatin_800ExtraBold',
  };
}
