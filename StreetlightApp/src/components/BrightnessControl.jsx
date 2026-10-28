import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Alert } from 'react-native';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Roundness } from '../constants/layout';
import { Spacing } from '../constants/spacing';

export const BrightnessControl = ({
  value,
  onValueChange,
  onApply,
  isActive = true,
  tintColor,
  titleStyle,
  containerStyle,
  showTitle = true,
  titleInside = false,
  titleText,
  isOffline = false,
  offlineMessage = 'Cannot turn on the streetlight because it is currently offline.',
}) => {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const [isApplying, setIsApplying] = useState(false);

  const styles = getStyles(colors);
  const activeColor = tintColor || colors.accent;

  const defaultTitle = t('brightnessLevel', { defaultValue: 'Brightness level' });
  const finalTitle = titleText || defaultTitle;

  const titleComponent = showTitle && (
    <Text style={[styles.sectionTitle, titleStyle]}>
      {finalTitle}
    </Text>
  );

  const handleApply = async () => {
    if (isOffline && value > 0) {
      Alert.alert('Offline', offlineMessage);
      if (onValueChange) {
        onValueChange(0);
      }
      return;
    }

    if (onApply) {
      setIsApplying(true);
      await onApply(value);
      setIsApplying(false);
    }
  };

  return (
    <View style={containerStyle}>
      {!titleInside && titleComponent}
      <View style={styles.brightnessSection}>
        <View style={styles.brightnessHeader}>
          {titleInside && titleComponent}
          <Text style={styles.brightnessValueText}>{value}%</Text>
        </View>

        <View style={{ width: '100%', alignItems: 'center', marginVertical: 8 }}>
          <Slider
            style={{ width: '66.66%', height: 40, transform: [{ scale: 1.5 }] }}
            minimumValue={0}
            maximumValue={100}
            step={5}
            value={value}
            onValueChange={onValueChange}
            minimumTrackTintColor={activeColor}
            maximumTrackTintColor={isDark ? '#4a4a4a' : '#d1d5db'}
            thumbTintColor={activeColor}
          />
        </View>

        <View style={styles.sliderLabels}>
          <Ionicons name="sunny-outline" size={16} color={colors.textDark} />
          
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
            <Ionicons name="sunny" size={20} color={isActive ? activeColor : colors.textDark} />
            
            <Pressable
              style={[
                styles.applyButton,
                { backgroundColor: isActive ? activeColor : colors.surfaceDark }
              ]}
              onPress={handleApply}
              disabled={!isActive || isApplying}
            >
              {isApplying ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={[styles.applyButtonText, !isActive && { color: colors.textMuted }]}>
                  {t('apply', { defaultValue: 'Apply' })}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
};

const getStyles = (colors) => StyleSheet.create({
  brightnessSection: {
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: Roundness.lg,
    padding: Spacing.md,
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  brightnessHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  brightnessValueText: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xs,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  applyButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Roundness.sm,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 70,
  },
  applyButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});

export default BrightnessControl;
