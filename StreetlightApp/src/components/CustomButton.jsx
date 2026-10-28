import React from 'react';
import { Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Roundness } from '@/constants/layout';
import { useTheme } from '@/context/ThemeContext';

export const CustomButton = ({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  textStyle,
}) => {
  const { colors } = useTheme();

  const getButtonStyles = (pressed) => {
    const base = styles.button;
    let variantStyle = {};

    switch (variant) {
      case 'primary':
        variantStyle = {
          backgroundColor: disabled ? colors.border : (pressed ? colors.accentDark : colors.accent),
        };
        break;
      case 'secondary':
        variantStyle = {
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderColor: pressed ? colors.text : colors.border,
        };
        break;
      case 'danger':
        variantStyle = {
          backgroundColor: disabled ? colors.border : (pressed ? 'rgba(239, 68, 68, 0.8)' : colors.danger),
        };
        break;
      case 'link':
        variantStyle = {
          backgroundColor: 'transparent',
          paddingVertical: Spacing.xs,
          paddingHorizontal: 0,
        };
        break;
    }

    return [base, variantStyle, style];
  };

  const getTextStyle = () => {
    const base = styles.text;
    let variantTextStyle = {};

    switch (variant) {
      case 'primary':
        variantTextStyle = { color: '#FFFFFF' };
        break;
      case 'secondary':
        variantTextStyle = { color: colors.text };
        break;
      case 'danger':
        variantTextStyle = { color: '#FFFFFF' };
        break;
      case 'link':
        variantTextStyle = {
          color: colors.accent,
          textDecorationLine: 'underline',
          ...Typography.caption,
          fontWeight: '600',
        };
        break;
    }

    return [base, variantTextStyle, textStyle];
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => getButtonStyles(pressed)}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? '#FFFFFF' : colors.text} size="small" />
      ) : (
        <Text style={getTextStyle()}>{title}</Text>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 52,
    borderRadius: Roundness.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
  },
  text: {
    ...Typography.button,
  },
});
export default CustomButton;
