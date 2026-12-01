export const COLORS = {
  // Warm paper-ledger palette
  background: '#F5F1E8',
  surface: '#FFFFFF',
  surfaceElevated: '#FCFBF7',
  ink: '#1C231F',
  secondaryInk: '#4F5752',
  mutedInk: '#676F69',
  primary: '#194A6B',
  primaryDark: '#12364F',

  // Attendance stamp inks
  present: '#176B3A',
  half: '#9A5B00',
  absent: '#B03028',
  paidLeave: '#285A99',
  holiday: '#525E69',
  whatsapp: '#1B7A43',

  // Hairlines & subtle surface tints
  border: '#E5DFD2',
  borderStrong: '#CFC7B6',
  track: '#EAE4D6',
  rowAlt: '#F3EFE6',
  primaryTint: '#EBF2F7',
  presentTint: '#E6F4EC',
  halfTint: '#FBF0DF',
  absentTint: '#FCEBE9',
  paidLeaveTint: '#EBF1FA',
  holidayTint: '#EFF2F5',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const RADIUS = 12;

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  sheet: 22,
  pill: 999,
};

export const SHADOW = {
  card: {
    shadowColor: '#1C231F',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  floating: {
    shadowColor: '#1C231F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 5,
  },
};

export const TOUCH = {
  minTarget: 48,
  mainButton: 52,
};

export const TYPE = {
  caption: 13,
  label: 14,
  body: 16,
  title: 19,
  heading: 24,
  money: 32,
};

export function getScaledType(textSize = 'normal') {
  if (textSize === 'large') {
    return {
      caption: 15,
      label: 16,
      body: 18,
      title: 21,
      heading: 26,
      money: 36,
    };
  }
  return TYPE;
}

export const TABULAR_NUMS = {
  fontVariant: ['tabular-nums'],
};

export function getFonts(language = 'en') {
  if (language === 'gu') {
    return {
      regular: 'MuktaVaani_400Regular',
      medium: 'MuktaVaani_500Medium',
      semiBold: 'MuktaVaani_600SemiBold',
      bold: 'MuktaVaani_700Bold',
    };
  }
  return {
    regular: 'Mukta_400Regular',
    medium: 'Mukta_500Medium',
    semiBold: 'Mukta_600SemiBold',
    bold: 'Mukta_700Bold',
  };
}
