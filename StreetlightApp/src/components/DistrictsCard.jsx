import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../context/LanguageContext';
import { Spacing } from '../constants/spacing';
import { Roundness } from '../constants/layout';

const MetricBox = ({ label, value, colors }) => (
  <View style={[styles.metricBox, { backgroundColor: colors.primary, borderColor: colors.border }]}>
    <Text style={[styles.metricLabel, { color: colors.textMuted }]}>{label.toUpperCase()}</Text>
    <Text style={[styles.metricValue, { color: colors.text }]}>{value}</Text>
  </View>
);

const DistrictsCard = ({ district, onPress }) => {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Pressable 
      style={({ pressed }) => [
        styles.card, 
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] }
      ]}
      onPress={onPress}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.superTitle, { color: colors.textMuted }]}>{t('district', { defaultValue: 'DISTRICT' }).toUpperCase()}</Text>
          <Text style={[styles.title, { color: colors.text }]}>{district.name}</Text>
          <Text style={[styles.status, { color: district.status === 'Active' ? colors.success : colors.danger }]}>
            {t('status', { defaultValue: 'Status' })}: {t(district.status.toLowerCase(), { defaultValue: district.status })}
          </Text>
        </View>
        <View style={[styles.iconContainer, { backgroundColor: colors.primary, borderColor: colors.border }]}>
          <Ionicons name="layers-outline" size={24} color={colors.accent} />
        </View>
      </View>

      <View style={styles.metricsGrid}>
        <MetricBox label={t('nagarpalikas', { defaultValue: 'Nagarpalikas' })} value={district.nagarpalikaCount} colors={colors} />
        <MetricBox label={t('wards', { defaultValue: 'Wards' })} value={district.wardCount} colors={colors} />
        <MetricBox label={t('gateways', { defaultValue: 'Gateways' })} value={district.gatewayCount} colors={colors} />
        <MetricBox label={t('lights', { defaultValue: 'Lights' })} value={district.lightCount} colors={colors} />
      </View>

      <View style={styles.actionButton}>
        <Text style={[styles.actionText, { color: colors.text }]}>{t('openDistrictDirectory', { defaultValue: 'Open District Directory' })}</Text>
        <Ionicons name="arrow-forward" size={16} color={colors.text} />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1.2,
    borderRadius: Roundness.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md,
  },
  superTitle: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 2,
  },
  status: {
    fontSize: 12,
    fontWeight: '600',
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  metricBox: {
    width: '48%', // two per row approx
    borderWidth: 1,
    borderRadius: Roundness.md,
    padding: Spacing.sm,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 6,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  actionButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.sm,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '700',
  },
});

export default DistrictsCard;
