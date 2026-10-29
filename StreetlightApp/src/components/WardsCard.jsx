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

const WardsCard = ({ ward, onPress }) => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  
  const isActive = ward.status === 'Active';

  return (
    <Pressable 
      style={({ pressed }) => [
        styles.card, 
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] }
      ]}
      onPress={onPress}
    >
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={[styles.iconContainer, { backgroundColor: colors.primary, borderColor: colors.border }]}>
            <Ionicons name="location-outline" size={20} color={colors.accent} />
          </View>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>{ward.name}</Text>
            <Text style={[styles.subTitle, { color: colors.textMuted }]}>{t('wardId', { defaultValue: 'Ward ID' })}: {ward.id}</Text>
          </View>
        </View>
        <View style={[
          styles.statusPill, 
          { backgroundColor: isActive ? 'rgba(16, 185, 129, 0.1)' : 'rgba(244, 63, 94, 0.1)' }
        ]}>
          <Text style={[styles.statusText, { color: isActive ? colors.success : colors.danger }]}>
            {t(ward.status.toLowerCase(), { defaultValue: ward.status })}
          </Text>
        </View>
      </View>

      <View style={styles.metricsGrid}>
        <MetricBox label={t('gateways', { defaultValue: 'Gateways' })} value={ward.gatewayCount} colors={colors} />
        <MetricBox label={t('lights', { defaultValue: 'Lights' })} value={ward.lightCount} colors={colors} />
        <MetricBox label={t('online', { defaultValue: 'Online' })} value={ward.onlineLights} colors={colors} />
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
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.sm,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 2,
  },
  subTitle: {
    fontSize: 11,
    fontWeight: '600',
  },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: Roundness.round,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  metricBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Roundness.sm,
    padding: Spacing.sm,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: '700',
    marginBottom: 6,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '800',
  },
});

export default WardsCard;
