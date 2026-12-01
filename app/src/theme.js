export const COLORS = {
  // Tidy paper-ledger palette (exact design tokens)
  background: '#F7F4ED',
  surface: '#FFFFFF',
  surfaceElevated: '#FAF8F3',
  ink: '#1F2421',
  secondaryInk: '#4F5752',
  mutedInk: '#646B66',
  primary: '#1D4E6F',
  primaryDark: '#153B55',

  // Attendance status inks
  present: '#1E6B3C',
  half: '#8A5200',
  absent: '#A8322A',
  paidLeave: '#2F5D9B',
  holiday: '#55606A',
  whatsapp: '#1E6B3C',

  // Hairline borders & flat surface tints
  border: '#D8D2C4',
  borderStrong: '#C5BCAE',
  track: '#E8E3D8',
  rowAlt: '#F2EEE4',
  primaryTint: '#E9F0F6',
  presentTint: '#E7F3EC',
  halfTint: '#FAF0DF',
  absentTint: '#FBECEB',
  paidLeaveTint: '#EAF0F8',
  holidayTint: '#EFF1F3',
};

// 8dp spacing grid
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

// Uniform 8dp corner radius across ledger cards, rows, inputs, and buttons
export const RADIUS = 8;

export const RADII = {
  sm: 8,
  md: 8,
  lg: 8,
  sheet: 12,
  pill: 8,
};

export const SHADOW = {
  card: {
    elevation: 0,
  },
  floating: {
    shadowColor: '#1F2421',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
  },
};

export const TOUCH = {
  minTarget: 48,
  mainButton: 56,
};

// Body >= 17sp, labels >= 15sp, money summary = 32sp bold
export const TYPE = {
  caption: 15,
  label: 15,
  body: 17,
  title: 20,
  heading: 24,
  money: 32,
};

export function getScaledType(textSize = 'normal') {
  if (textSize === 'large') {
    return {
      caption: 17,
      label: 17,
      body: 19,
      title: 22,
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
