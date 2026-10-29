import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';
import { Roundness } from '../../constants/layout';

export const TeamScreen = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const { 
    activeMembers, 
    fetchActiveMembers, 
    removeMember,
    pendingAccounts,
    fetchPendingAccounts,
    approveAccount,
    rejectAccount
  } = useApp();

  useEffect(() => {
    fetchActiveMembers();
    fetchPendingAccounts();
  }, [fetchActiveMembers, fetchPendingAccounts]);

  const styles = getStyles(colors);

  const handleRemove = (id) => {
    Alert.alert(
      t('removeMember', { defaultValue: 'Remove Member' }),
      t('confirmRemoveMember', { defaultValue: 'Are you sure you want to remove this member?' }),
      [
        { text: t('cancel', { defaultValue: 'Cancel' }), style: 'cancel' },
        { 
          text: t('remove', { defaultValue: 'Remove' }), 
          style: 'destructive',
          onPress: () => removeMember(id) 
        }
      ]
    );
  };

  const handleApprove = (id) => {
    approveAccount(id);
  };

  const handleReject = (id) => {
    rejectAccount(id);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.primary} />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('teamManagement', { defaultValue: 'Team Management' })}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.subTitle}>
          {t('teamDesc', { defaultValue: 'Manage users, installers, and pending approvals.' })}
        </Text>

        {/* Pending Approvals Card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(234, 179, 8, 0.1)' }]}>
              <Ionicons name="shield-half-outline" size={20} color="#EAB308" />
            </View>
            <View style={styles.sectionHeaderTextContainer}>
              <Text style={[styles.sectionTitle, { color: '#EAB308' }]}>{t('pendingApprovals', { defaultValue: 'Pending Approvals' })}</Text>
              <Text style={styles.sectionSub}>
                {t('pendingApprovalsDesc', { defaultValue: 'Review access requests for your organization.' })}
              </Text>
            </View>
          </View>
          
          {pendingAccounts && pendingAccounts.length > 0 ? (
            pendingAccounts.map((account) => (
              <View key={account.id} style={styles.memberItem}>
                <View style={styles.memberInfo}>
                  <View style={styles.memberNameRow}>
                    <Text style={styles.memberName}>{account.username || account.email}</Text>
                    <View style={styles.roleBadge}>
                      <Text style={styles.roleBadgeText}>{account.role?.toUpperCase() || 'USER'}</Text>
                    </View>
                  </View>
                  <View style={styles.memberDetailsRow}>
                    <Ionicons name="mail-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.memberEmail}>{account.email}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: Spacing.xs }}>
                  <Pressable style={({ pressed }) => [
                    styles.actionButton,
                    { backgroundColor: 'rgba(34, 197, 94, 0.1)' },
                    pressed && { backgroundColor: 'rgba(34, 197, 94, 0.2)' }
                  ]} onPress={() => handleApprove(account.id)}>
                    <Ionicons name="checkmark" size={16} color="#22C55E" />
                  </Pressable>
                  <Pressable style={({ pressed }) => [
                    styles.actionButton,
                    { backgroundColor: 'rgba(239, 68, 68, 0.1)' },
                    pressed && { backgroundColor: 'rgba(239, 68, 68, 0.2)' }
                  ]} onPress={() => handleReject(account.id)}>
                    <Ionicons name="close" size={16} color={colors.error} />
                  </Pressable>
                </View>
              </View>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="person-outline" size={40} color={colors.textMuted} style={styles.emptyStateIcon} />
              <Text style={styles.emptyStateText}>
                {t('noPendingRequests', { defaultValue: 'No pending account requests at the moment.' })}
              </Text>
            </View>
          )}
        </View>

        {/* Active Team Members Card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(56, 189, 248, 0.1)' }]}>
              <Ionicons name="person-outline" size={20} color="#38BDF8" />
            </View>
            <View style={styles.sectionHeaderTextContainer}>
              <Text style={[styles.sectionTitle, { color: '#38BDF8' }]}>{t('activeTeamMembers', { defaultValue: 'Active Team Members' })}</Text>
              <Text style={styles.sectionSub}>
                {t('activeTeamMembersDesc', { defaultValue: 'Current members in your organization.' })}
              </Text>
            </View>
          </View>
          
          {activeMembers && activeMembers.length > 0 ? (
            activeMembers.map((member) => (
              <View key={member.id} style={[styles.memberItem, { marginBottom: Spacing.sm }]}>
                <View style={styles.memberInfo}>
                  <View style={styles.memberNameRow}>
                    <Text style={styles.memberName}>{member.username || member.email || member.first_name || 'User'}</Text>
                    <View style={styles.roleBadge}>
                      <Text style={styles.roleBadgeText}>{member.role?.toUpperCase() || 'USER'}</Text>
                    </View>
                  </View>
                  <View style={styles.memberDetailsRow}>
                    <Ionicons name="mail-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.memberEmail}>{member.email}</Text>
                    {member.created_at && (
                       <Text style={styles.memberJoined}>
                         Joined: {new Date(member.created_at).toLocaleDateString()}
                       </Text>
                    )}
                  </View>
                </View>
                
                <Pressable 
                  style={({ pressed }) => [
                    styles.removeButton,
                    pressed && styles.removeButtonPressed
                  ]}
                  onPress={() => handleRemove(member.id)}
                >
                  <Ionicons name="person-remove-outline" size={16} color={colors.error} />
                  <Text style={styles.removeButtonText}>{t('remove', { defaultValue: 'Remove' })}</Text>
                </Pressable>
              </View>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="people-outline" size={40} color={colors.textMuted} style={styles.emptyStateIcon} />
              <Text style={styles.emptyStateText}>
                {t('noActiveMembers', { defaultValue: 'No active team members.' })}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    height: 56,
    backgroundColor: colors.primary,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Roundness.full,
  },
  pressed: {
    backgroundColor: colors.surface,
  },
  headerTitle: {
    ...Typography.h3,
    color: colors.text,
    fontWeight: '800',
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.md,
  },
  subTitle: {
    ...Typography.body,
    color: colors.textMuted,
    marginBottom: Spacing.xl,
    marginTop: Spacing.sm,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: Roundness.lg,
    padding: Spacing.md,
    marginBottom: Spacing.xl,
    borderWidth: 1.2,
    borderColor: colors.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: Roundness.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  sectionHeaderTextContainer: {
    flex: 1,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    fontSize: 16,
    marginBottom: 2,
  },
  sectionSub: {
    ...Typography.caption,
    color: colors.textMuted,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
  },
  emptyStateIcon: {
    marginBottom: Spacing.sm,
    opacity: 0.5,
  },
  emptyStateText: {
    ...Typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  memberItem: {
    backgroundColor: colors.surfaceDark,
    borderRadius: Roundness.md,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
  },
  memberInfo: {
    flex: 1,
  },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  memberName: {
    ...Typography.bodyBold,
    color: colors.text,
    marginRight: Spacing.sm,
  },
  roleBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: Roundness.sm,
  },
  roleBadgeText: {
    ...Typography.caption,
    fontSize: 10,
    color: colors.text,
    fontWeight: '700',
  },
  memberDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  memberEmail: {
    ...Typography.caption,
    color: colors.textMuted,
    marginLeft: 4,
    marginRight: Spacing.md,
  },
  memberJoined: {
    ...Typography.caption,
    color: colors.textMuted,
  },
  removeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Roundness.md,
  },
  removeButtonPressed: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  removeButtonText: {
    ...Typography.caption,
    color: colors.error,
    fontWeight: '600',
    marginLeft: 4,
  },
  actionButton: {
    padding: Spacing.xs,
    borderRadius: Roundness.sm,
    justifyContent: 'center',
    alignItems: 'center',
    width: 32,
    height: 32,
  },
});

export default TeamScreen;
