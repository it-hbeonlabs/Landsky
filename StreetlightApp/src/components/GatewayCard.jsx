import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Roundness } from '../constants/layout';
import { Spacing } from '../constants/spacing';
import { Typography } from '../constants/typography';
import { useTranslation } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import CustomAlert from './CustomAlert';

export const GatewayCard = React.memo(({ item, onPress, onDelete }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isOnline =
    item.connectionStatus === 'on' ||
    item.connectionStatus === 'ON' ||
    item.connectionStatus === true ||
    item.connectionStatus === 1 ||
    (item.status === 'ON' && !['off', 'OFF', 0, false].includes(item.connectionStatus));
  const [deleteAlertVisible, setDeleteAlertVisible] = React.useState(false);

  const styles = getStyles(colors);

  // Animation value for ON/OFF transition (0 = OFF, 1 = ON)
  const glowAnim = React.useRef(new Animated.Value(isOnline ? 1 : 0)).current;

  React.useEffect(() => {
    Animated.timing(glowAnim, {
      toValue: isOnline ? 1 : 0,
      duration: 500,
      useNativeDriver: false,
    }).start();
  }, [isOnline, glowAnim]);

  const handlePress = () => {
    if (onPress) {
      onPress(item.id);
    }
  };

  const handleDeletePress = () => {
    if (!onDelete) return;
    setDeleteAlertVisible(true);
  };

  const renderThumbnail = () => {
    const signalScale = glowAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.6, 1.2],
    });
    const signalColor = glowAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['rgba(0, 0, 0, 0)', 'rgba(0, 176, 96, 0.2)'],
    });
    const indicatorColor = glowAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['#94A3B8', '#00B060'],
    });

    return (
      <View style={styles.thumbnailContainer}>
        {/* Glow circle background */}
        <Animated.View
          style={[
            styles.glowCircle,
            {
              backgroundColor: signalColor,
              transform: [{ scale: signalScale }]
            }
          ]}
        />

        {/* Minimal Gateway Graphic */}
        <View style={styles.gatewayGraphic}>
          {/* Main Body */}
          <View style={styles.gatewayBody} />
          {/* Antenna */}
          <View style={styles.gatewayAntenna} />
          {/* LED Indicators */}
          <View style={styles.ledRow}>
            <Animated.View style={[styles.ledDot, { backgroundColor: indicatorColor }]} />
            <View style={[styles.ledDot, { backgroundColor: '#94A3B8' }]} />
            <View style={[styles.ledDot, { backgroundColor: '#94A3B8' }]} />
          </View>
        </View>

        {/* Status Dot in corner of the image */}
        <View
          style={[
            styles.statusDotOverlay,
            { backgroundColor: isOnline ? colors.success : colors.danger },
          ]}
        />
      </View>
    );
  };

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed,
      ]}
    >
      <View style={styles.cardContent}>
        {/* Left side: Animated Gateway Graphic */}
        {renderThumbnail()}

        {/* Right side: Device Details */}
        <View style={styles.detailsCol}>
          <Text style={styles.deviceName} numberOfLines={1} ellipsizeMode="tail">
            {t(item.name) || `Gateway ${item.id}`}
          </Text>

          <Text style={styles.serialNumber} numberOfLines={1}>
            EUI: {item.eui || 'N/A'}
          </Text>
        </View>

        {/* Delete Trigger */}
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            handleDeletePress();
          }}
          style={({ pressed }) => [
            styles.deleteBtn,
            pressed && styles.deleteBtnPressed,
          ]}
        >
          <Ionicons name="trash-outline" size={16} color={colors.danger} />
        </Pressable>
      </View>

      <CustomAlert
        visible={deleteAlertVisible}
        title={t('deleteGatewayAssetTitle')}
        message={t('deleteGatewayAssetConfirm')}
        buttons={[
          {
            text: t('cancel'),
            style: 'cancel',
            onPress: () => setDeleteAlertVisible(false),
          },
          {
            text: t('delete'),
            style: 'destructive',
            onPress: () => {
              setDeleteAlertVisible(false);
              onDelete(item.id);
            },
          },
        ]}
        onRequestClose={() => setDeleteAlertVisible(false)}
      />
    </Pressable>
  );
});

const getStyles = (colors) => StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: Roundness.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.2,
    borderColor: colors.border,
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardPressed: {
    backgroundColor: colors.surfaceDark,
    borderColor: colors.accent,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  thumbnailContainer: {
    width: 68,
    height: 68,
    borderRadius: Roundness.md,
    backgroundColor: colors.surfaceDark,
    borderWidth: 1.2,
    borderColor: colors.border,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'visible',
  },
  glowCircle: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    left: 12,
    top: 12,
    zIndex: 1,
  },
  gatewayGraphic: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    zIndex: 3,
  },
  gatewayBody: {
    width: 28,
    height: 16,
    backgroundColor: '#64748B',
    borderRadius: 4,
    position: 'absolute',
    bottom: 4,
  },
  gatewayAntenna: {
    width: 3,
    height: 14,
    backgroundColor: '#94A3B8',
    position: 'absolute',
    top: 2,
    left: 17,
  },
  ledRow: {
    flexDirection: 'row',
    gap: 3,
    position: 'absolute',
    bottom: 8,
  },
  ledDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },
  statusDotOverlay: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: colors.surface,
    zIndex: 4,
  },
  detailsCol: {
    flex: 1,
    marginLeft: Spacing.md,
    justifyContent: 'center',
  },
  deviceName: {
    ...Typography.bodyBold,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  serialNumber: {
    ...Typography.caption,
    color: colors.textMuted,
    fontSize: 12,
  },
  deleteBtn: {
    padding: Spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.dangerBg,
  },
  deleteBtnPressed: {
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
  },
});

GatewayCard.displayName = 'GatewayCard';

export default GatewayCard;
