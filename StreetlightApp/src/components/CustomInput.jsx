import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Roundness } from '@/constants/layout';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';

export const CustomInput = ({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  error,
  iconName,
  keyboardType = 'default',
  style,
  autoComplete = 'off',
  textContentType = 'none',
  importantForAutofill = 'no',
  autoCorrect = false,
  ...rest
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { colors } = useTheme();

  const styles = getStyles(colors);

  const getContainerStyle = () => {
    return [
      styles.inputContainer,
      isFocused ? styles.inputContainerFocused : {},
      error ? styles.inputContainerError : {},
    ];
  };

  return (
    <View style={[styles.container, style]}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={getContainerStyle()}>
        {iconName && (
          <Ionicons
            name={iconName}
            size={20}
            color={error ? colors.danger : (isFocused ? colors.accent : colors.textMuted)}
            style={styles.icon}
          />
        )}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textDark}
          secureTextEntry={secureTextEntry && !showPassword}
          keyboardType={keyboardType}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={autoCorrect}
          autoComplete={autoComplete}
          textContentType={textContentType}
          importantForAutofill={importantForAutofill}
          {...rest}
        />
        {secureTextEntry && (
          <Ionicons
            name={showPassword ? 'eye-off-outline' : 'eye-outline'}
            size={20}
            color={colors.textMuted}
            style={styles.rightIcon}
            onPress={() => setShowPassword(!showPassword)}
          />
        )}
      </View>
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    marginBottom: Spacing.md,
    alignSelf: 'stretch',
  },
  label: {
    ...Typography.caption,
    color: colors.textMuted,
    marginBottom: Spacing.xs,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  inputContainer: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: Roundness.md,
    paddingHorizontal: Spacing.md,
  },
  inputContainerFocused: {
    borderColor: colors.accent,
    backgroundColor: colors.surfaceDark,
  },
  inputContainerError: {
    borderColor: colors.danger,
  },
  icon: {
    marginRight: Spacing.sm,
  },
  input: {
    flex: 1,
    height: '100%',
    color: colors.text,
    ...Typography.body,
  },
  rightIcon: {
    marginLeft: Spacing.sm,
    padding: 4,
  },
  errorText: {
    ...Typography.caption,
    color: colors.danger,
    marginTop: Spacing.xs,
  },
});
export default CustomInput;
