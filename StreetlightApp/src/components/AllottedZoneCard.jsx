import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { Spacing } from '../constants/spacing';
import { Typography } from '../constants/typography';
import { Roundness } from '../constants/layout';

export const AllottedZoneCard = ({ item, canDelete = false, onDirectionPress, onDeletePress }) => {
  const { colors } = useTheme();
  const styles = getStyles(colors);

  const allottedByUsername =
    item?.allotted_by_username ||
    item?.allotted_by_email ||
    'N/A';

  return (
    <View style={styles.zoneCard}>
      <View style={styles.zoneContent}>
        <Text style={styles.zoneTitle}>{item?.zone_name}</Text>
        <Text style={styles.allottedByText}>Allotted by: {allottedByUsername}</Text>
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          style={({ pressed }) => [
            styles.directionBtn,
            pressed && styles.directionBtnPressed,
          ]}
          onPress={() => onDirectionPress?.(item)}
        >
          <Ionicons name="navigate-outline" size={16} color="#0284C7" />
        </Pressable>

        {canDelete && (
          <Pressable
            style={({ pressed }) => [
              styles.deleteBtn,
              pressed && styles.deleteBtnPressed,
            ]}
            onPress={() => onDeletePress?.(item)}
          >
            <Ionicons name="trash-outline" size={16} color={colors.error} />
          </Pressable>
        )}
      </View>
    </View>
  );
};

const getStyles = (colors) => StyleSheet.create({
  zoneCard: {
    backgroundColor: colors.surface,
    borderRadius: Roundness.md,
    padding: Spacing.md,
    borderWidth: 1.2,
    borderColor: colors.border,
    marginBottom: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  zoneContent: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  zoneTitle: {
    ...Typography.bodyBold,
    color: colors.text,
    marginBottom: 4,
  },
  allottedByText: {
    ...Typography.caption,
    color: colors.textMuted,
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  directionBtn: {
    width: 34,
    height: 34,
    borderRadius: Roundness.sm,
    backgroundColor: 'rgba(2, 132, 199, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  directionBtnPressed: {
    backgroundColor: 'rgba(2, 132, 199, 0.22)',
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: Roundness.sm,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnPressed: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
});

export default AllottedZoneCard;
