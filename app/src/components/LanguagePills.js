import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LANGUAGES } from '../strings';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';

export function LanguagePills() {
  const { language, setLanguage, fonts } = useLanguage();

  return (
    <View style={styles.row}>
      {LANGUAGES.map((item) => {
        const selected = language === item.code;
        return (
          <Pressable
            key={item.code}
            onPress={() => setLanguage(item.code)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[
              styles.pill,
              {
                backgroundColor: selected ? COLORS.primary : COLORS.surface,
                borderColor: selected ? COLORS.primary : COLORS.border,
              },
            ]}
          >
            <Text
              style={[
                styles.label,
                {
                  color: selected ? COLORS.surface : COLORS.ink,
                  fontFamily: fonts.semiBold,
                },
              ]}
            >
              {item.nativeLabel}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  pill: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  label: {
    fontSize: TYPE.label,
  },
});
