import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Roundness } from '../constants/layout';
import { Spacing } from '../constants/spacing';

const CustomAlert = ({
  visible,
  title,
  message,
  buttons = [],
  onRequestClose,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => getStyles(colors), [colors]);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onRequestClose}
    >
      <View style={styles.overlay}>
        <View style={styles.alertBox}>
          {title ? <Text style={styles.title}>{title}</Text> : null}
          {message ? <Text style={styles.message}>{message}</Text> : null}
          
          <View style={styles.buttonContainer}>
            {buttons && buttons.length > 0 ? (
              buttons.map((btn, index) => {
                const isDestructive = btn.style === 'destructive';
                const isCancel = btn.style === 'cancel';
                
                let btnBg = colors.surfaceDark;
                let textColor = colors.text;
                
                if (isDestructive) {
                  btnBg = colors.danger;
                  textColor = '#FFFFFF';
                } else if (isCancel) {
                  btnBg = colors.surface;
                } else {
                  // positive/default action (e.g. Save, Proceed, OK)
                  btnBg = colors.accent;
                  textColor = '#FFFFFF';
                }

                return (
                  <Pressable
                    key={index}
                    onPress={() => {
                      if (btn.onPress) {
                        btn.onPress();
                      } else if (onRequestClose) {
                        onRequestClose();
                      }
                    }}
                    style={[
                      styles.button,
                      { backgroundColor: btnBg },
                      isCancel && { borderWidth: 1.5, borderColor: colors.border },
                      buttons.length > 2 && { width: '100%', marginBottom: Spacing.xs },
                    ]}
                  >
                    <Text style={[styles.buttonText, { color: textColor }]}>
                      {btn.text}
                    </Text>
                  </Pressable>
                );
              })
            ) : (
              <Pressable
                onPress={onRequestClose}
                style={[styles.button, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>OK</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const getStyles = (colors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      padding: Spacing.lg,
    },
    alertBox: {
      width: '90%',
      backgroundColor: colors.surface,
      borderRadius: Roundness.lg,
      borderWidth: 1.5,
      borderColor: colors.border,
      padding: Spacing.lg,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.3,
      shadowRadius: 20,
      elevation: 10,
      alignItems: 'center',
    },
    title: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
      marginBottom: Spacing.sm,
      textAlign: 'center',
    },
    message: {
      fontSize: 14,
      fontWeight: '500',
      color: colors.textMuted,
      marginBottom: Spacing.lg,
      textAlign: 'center',
      lineHeight: 20,
    },
    buttonContainer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: Spacing.sm,
      width: '100%',
    },
    button: {
      flex: 1,
      height: 44,
      borderRadius: Roundness.md,
      justifyContent: 'center',
      alignItems: 'center',
      minWidth: 100,
    },
    buttonText: {
      fontWeight: '700',
      fontSize: 14,
    },
  });

export default CustomAlert;
