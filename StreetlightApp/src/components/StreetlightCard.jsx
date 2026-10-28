import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Roundness } from '../constants/layout';
import { Spacing } from '../constants/spacing';
import { Typography } from '../constants/typography';
import { useTranslation } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import CustomAlert from './CustomAlert';

export const StreetlightCard = React.memo(({ item, onPress, onDelete }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isLightOn = item.status === 'ON';
  const isDeviceOnline = item.connectionStatus === 'on' || item.connectionStatus === 'ON';
  const [deleteAlertVisible, setDeleteAlertVisible] = React.useState(false);

  const styles = getStyles(colors);

  // Animation value for ON/OFF transition (0 = OFF, 1 = ON)
  const glowAnim = React.useRef(new Animated.Value(isLightOn ? 1 : 0)).current;

  React.useEffect(() => {
    Animated.timing(glowAnim, {
      toValue: isLightOn ? 1 : 0,
      duration: 500,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: false,
    }).start();
  }, [isLightOn, glowAnim]);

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
    // Interpolate animated values
    const beamScale = glowAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.4, 1.1],
    });
    const beamOpacity = glowAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 0.7],
    });
    const glowColor = glowAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['rgba(0, 0, 0, 0)', 'rgba(255, 235, 59, 0.25)'],
    });
    const bulbColor = glowAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['#94A3B8', '#FFD54F'],
    });

    return (
      <View style={styles.thumbnailContainer}>
        {/* Glow circle background centered near bulb */}
        <Animated.View
          style={[
            styles.glowCircle,
            {
              backgroundColor: glowColor,
              transform: [{ scale: beamScale }]
            }
          ]}
        />

        {/* Light Beam Cone projecting down from lamp head */}
        <Animated.View
          style={[
            styles.lightBeam,
            {
              opacity: beamOpacity,
              transform: [{ scaleY: beamScale }],
            }
          ]}
        />

        {/* Minimal Streetlight Pole Graphic */}
        <View style={styles.poleGraphic}>
          {/* Main Pole */}
          <View style={styles.mainPoleBar} />
          {/* Arm curved */}
          <View style={styles.poleArm} />
          {/* Lamp Head */}
          <View style={styles.lampHead} />
          {/* Glowing bulb */}
          <Animated.View style={[styles.glowingBulb, { backgroundColor: bulbColor }]} />
        </View>

        {/* Status Dot in corner of the image */}
        <View
          style={[
            styles.statusDotOverlay,
            {
              backgroundColor: !isDeviceOnline
                ? colors.danger
                : isLightOn
                ? colors.success
                : '#BDBDBD',
            },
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
        {/* Left side: Animated Streetlight Graphic */}
        {renderThumbnail()}

        {/* Right side: Device Details */}
        <View style={styles.detailsCol}>
          <Text style={styles.deviceName} numberOfLines={1} ellipsizeMode="tail">
            {t(item.name) || `Streetlight ${item.poleNumber}`}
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
        title={t('deleteStreetlightAssetTitle')}
        message={t('deleteStreetlightAssetConfirm')}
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
    left: 17,
    top: 5,
    zIndex: 1,
  },
  lightBeam: {
    position: 'absolute',
    left: 22,
    top: 27,
    width: 0,
    height: 0,
    borderLeftWidth: 16,
    borderRightWidth: 16,
    borderBottomWidth: 38,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: 'rgba(255, 235, 59, 0.45)',
    zIndex: 2,
  },
  poleGraphic: {
    position: 'absolute',
    width: 40,
    height: 50,
    left: 14,
    top: 9,
    zIndex: 3,
  },
  mainPoleBar: {
    width: 2.5,
    height: 38,
    backgroundColor: '#94A3B8',
    position: 'absolute',
    left: 8,
    bottom: 4,
  },
  poleArm: {
    width: 14,
    height: 8,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderColor: '#94A3B8',
    borderTopRightRadius: 6,
    position: 'absolute',
    left: 8,
    top: 8,
  },
  lampHead: {
    width: 10,
    height: 4,
    backgroundColor: '#64748B',
    position: 'absolute',
    left: 16,
    top: 14,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  glowingBulb: {
    width: 4,
    height: 4,
    borderRadius: 2,
    position: 'absolute',
    left: 20,
    top: 18,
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

StreetlightCard.displayName = 'StreetlightCard';

export default StreetlightCard;
