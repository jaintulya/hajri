export const COLORS = {
  background: '#F7F4ED',
  surface: '#FFFFFF',
  ink: '#1F2421',
  secondaryInk: '#4F5752',
  primary: '#1D4E6F',
  present: '#1E6B3C',
  half: '#8A5200',
  absent: '#A8322A',
  paidLeave: '#2F5D9B',
  holiday: '#55606A',
  border: '#D8D2C4',

  // Subtle flat register row & notice fills
  rowAlt: '#F1EDE3',
  primaryTint: '#E9F0F5',
  presentTint: '#E8F2EC',
  halfTint: '#F7EFE2',
  absentTint: '#F7EAE9',
  paidLeaveTint: '#EAF0F8',
  holidayTint: '#ECEFF1',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const RADIUS = 8;

export const TOUCH = {
  minTarget: 48,
  mainButton: 56,
};

export const TYPE = {
  label: 15,
  body: 17,
  title: 20,
  heading: 24,
  money: 32,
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
