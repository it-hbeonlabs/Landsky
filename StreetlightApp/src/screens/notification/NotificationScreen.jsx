import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from '../../context/LanguageContext';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';
import { Roundness } from '../../constants/layout';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';

export const NotificationScreen = () => {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { notifications, markAllNotificationsAsRead, markNotificationAsRead } = useApp();
  const { colors, isDark } = useTheme();

  const styles = getStyles(colors);

  // Helper for notification icons and colors
  const getIconDetails = (type) => {
    switch (type) {
      case 'install':
        return { name: 'construct-outline', color: '#3B82F6', bgColor: 'rgba(59, 130, 246, 0.1)' };
      case 'alert':
        return { name: 'warning-outline', color: colors.danger, bgColor: colors.dangerBg };
      case 'maintenance':
      default:
        return { name: 'time-outline', color: colors.success, bgColor: colors.successBg };
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.primary} />
      
      {/* Header Bar */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('notifications')}</Text>
        <Pressable 
          onPress={markAllNotificationsAsRead} 
          style={({ pressed }) => [
            styles.markAllReadButton,
            pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }
          ]}
        >
          <Ionicons name="checkmark-done-outline" size={24} color={colors.text} />
        </Pressable>
      </View>

      {/* List */}
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const { name, color, bgColor } = getIconDetails(item.type);
          return (
            <Pressable
              onPress={() => markNotificationAsRead(item.id)}
              style={({ pressed }) => [
                styles.card,
                !item.read && styles.unreadCard,
                pressed && styles.cardPressed,
              ]}
            >
              <View style={[styles.iconWrapper, { backgroundColor: bgColor }]}>
                <Ionicons name={name} size={20} color={color} />
              </View>
              <View style={styles.textCol}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{t(item.title)}</Text>
                  <Text style={styles.timeText}>{item.time}</Text>
                </View>
                <Text style={styles.cardMessage}>{t(item.message)}</Text>
              </View>
              {!item.read && <View style={styles.unreadDot} />}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="notifications-off-outline" size={48} color={colors.textDark} />
            <Text style={styles.emptyTitle}>{t('noNotifications')}</Text>
            <Text style={styles.emptySub}>{t('allCatchupLogsClear')}</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    backgroundColor: colors.primary,
  },
  backButton: {
    padding: Spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
    width: 40,
    height: 40,
  },
  headerTitle: {
    ...Typography.h3,
    color: colors.text,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  markAllReadButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surfaceDark,
  },
  listContent: {
    padding: Spacing.md,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: Roundness.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    position: 'relative',
  },
  unreadCard: {
    borderColor: colors.accent,
    backgroundColor: colors.surfaceDark,
  },
  cardPressed: {
    opacity: 0.9,
    backgroundColor: colors.surfaceDark,
  },
  iconWrapper: {
    width: 40,
    height: 40,
    borderRadius: Roundness.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  textCol: {
    flex: 1,
    justifyContent: 'center',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitle: {
    ...Typography.bodyBold,
    color: colors.text,
    flex: 1,
    marginRight: Spacing.xs,
  },
  timeText: {
    ...Typography.caption,
    color: colors.textMuted,
    fontSize: 10,
  },
  cardMessage: {
    ...Typography.caption,
    color: colors.textMuted,
    lineHeight: 15,
  },
  unreadDot: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl * 2,
  },
  emptyTitle: {
    ...Typography.h3,
    color: colors.text,
    marginTop: Spacing.md,
  },
  emptySub: {
    ...Typography.caption,
    color: colors.textMuted,
    marginTop: 4,
  },
});

export default NotificationScreen;
