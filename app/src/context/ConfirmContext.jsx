import React, { createContext, useCallback, useContext, useState } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, SHADOW, SPACING, TOUCH, TYPE, getLineHeight } from '../theme';
import { useLanguage } from './LanguageContext';

const ConfirmContext = createContext(null);

/**
 * Provides cross-platform confirmation dialogs (native Alert on mobile, bottom-sheet style modal on web).
 */
export function ConfirmProvider({ children }) {
  const { fonts, language, type } = useLanguage();
  const [dialog, setDialog] = useState(null);

  const showConfirm = useCallback(({ title, message, buttons = [] }) => {
    if (Platform.OS !== 'web') {
      Alert.alert(title, message, buttons);
      return;
    }
    setDialog({ title, message, buttons });
  }, []);

  function handlePressButton(btn) {
    setDialog(null);
    if (btn && typeof btn.onPress === 'function') {
      btn.onPress();
    }
  }

  return (
    <ConfirmContext.Provider value={{ showConfirm }}>
      {children}
      {Platform.OS === 'web' && dialog ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setDialog(null)}>
          <View style={styles.backdrop}>
            <View style={[styles.card, SHADOW.receipt]}>
              {dialog.title ? (
                <Text
                  style={[
                    styles.title,
                    {
                      fontFamily: fonts.extraBold,
                      fontSize: type.title,
                      lineHeight: getLineHeight(type.title, language),
                    },
                  ]}
                >
                  {dialog.title}
                </Text>
              ) : null}
              {dialog.message ? (
                <Text
                  style={[
                    styles.message,
                    {
                      fontFamily: fonts.regular,
                      fontSize: type.body,
                      lineHeight: getLineHeight(type.body, language),
                    },
                  ]}
                >
                  {dialog.message}
                </Text>
              ) : null}
              <View style={styles.btnStack}>
                {dialog.buttons.map((btn, idx) => {
                  const isCancel = btn.style === 'cancel';
                  const isDestructive = btn.style === 'destructive';
                  return (
                    <Pressable
                      key={`${btn.text}-${idx}`}
                      onPress={() => handlePressButton(btn)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.actionBtn,
                        {
                          backgroundColor: isCancel
                            ? COLORS.surface
                            : isDestructive
                              ? COLORS.absent
                              : COLORS.primary,
                          borderColor: isCancel
                            ? COLORS.borderStrong
                            : isDestructive
                              ? COLORS.absent
                              : COLORS.primary,
                          opacity: pressed ? 0.85 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.actionLabel,
                          {
                            color: isCancel ? COLORS.ink : COLORS.surface,
                            fontFamily: isCancel ? fonts.semiBold : fonts.bold,
                            fontSize: type.body,
                          },
                        ]}
                      >
                        {btn.text}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    return {
      showConfirm: ({ title, message, buttons }) => Alert.alert(title, message, buttons),
    };
  }
  return ctx;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
  },
  title: {
    fontSize: TYPE.title,
    color: COLORS.ink,
    marginBottom: SPACING.xs + 2,
  },
  message: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
    lineHeight: 24,
    marginBottom: SPACING.md + 4,
  },
  btnStack: {
    gap: SPACING.sm,
  },
  actionBtn: {
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: TYPE.body,
    textAlign: 'center',
  },
});
