import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Roundness } from '../constants/layout';
import { Spacing } from '../constants/spacing';

/**
 * StreetlightDiagram Component
 *
 * A visual presentation diagram illustrating the streetlight fixture and its illumination state:
 * - Sturdy vertical steel pole, curved mast arm, aerodynamic luminaire casing
 * - Conical light beam, glowing emitter, and ground illumination pool when ON
 * - Sleek deactivated state when OFF
 * - Shows ON/OFF status badge in the Top Right corner
 * - Non-clickable (visual effects only; toggling is handled strictly via dedicated buttons)
 */
export const StreetlightDiagram = ({
  isOn = false,
  color = 'White', // 'Warm' | 'White'
  isOffline = false,
  title,
  statusOnText,
  statusOffText,
  showStatusBadge = true,
  containerStyle,
}) => {
  const { colors, isDark } = useTheme();

  // Animation progress for smooth lighting transition (0 = OFF, 1 = ON)
  const animValue = useRef(new Animated.Value(isOn ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(animValue, {
      toValue: isOn ? 1 : 0,
      duration: 350,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: false,
    }).start();
  }, [isOn, animValue]);

  const isWarm = color === 'Warm' || color === 'warm' || color === 'yellow';

  // Dynamic light beam & bulb colors based on selected light color
  const bulbGlowColor = isWarm ? '#FFD54F' : '#FFF9C4';
  const bulbHaloInner = isWarm ? 'rgba(255, 213, 79, 0.45)' : 'rgba(255, 249, 196, 0.50)';
  const bulbHaloOuter = isWarm ? 'rgba(255, 213, 79, 0.18)' : 'rgba(255, 249, 196, 0.22)';
  const beamConeColor = isWarm ? 'rgba(255, 213, 79, 0.26)' : 'rgba(255, 249, 196, 0.30)';
  const groundPoolColor = isWarm ? 'rgba(255, 213, 79, 0.32)' : 'rgba(255, 249, 196, 0.36)';

  // Interpolated animated values
  const beamOpacity = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  const beamScaleY = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 1],
  });

  const bulbColorInterpolated = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['#64748B', bulbGlowColor],
  });

  const styles = getStyles(colors, isDark);

  const resolvedStatusOn = statusOnText || 'ON';
  const resolvedStatusOff = statusOffText || 'OFF';

  return (
    <View
      style={[
        styles.cardContainer,
        isOn ? styles.cardContainerOn : styles.cardContainerOff,
        containerStyle,
      ]}
    >
      {/* ─── TOP SECTION: Title and Top-Right Status Badge ─── */}
      {title ? (
        <View style={styles.headerRow}>
          {/* <Text style={styles.titleText}>{title}</Text>
          {showStatusBadge && (
            <View style={[styles.statusBadge, isOn ? styles.statusBadgeOn : styles.statusBadgeOff]}>
              <View style={[styles.statusDot, { backgroundColor: isOn ? colors.success : '#BDBDBD' }]} />
              <Text style={[styles.statusBadgeText, { color: isOn ? colors.success : colors.textMuted }]}>
                {isOn ? resolvedStatusOn : resolvedStatusOff}
              </Text>
            </View>
          )} */}
        </View>
      ) : showStatusBadge ? (
        <View style={styles.topRightStatusContainer}>
          <View style={[styles.statusBadge, isOn ? styles.statusBadgeOn : styles.statusBadgeOff]}>
            <View style={[styles.statusDot, { backgroundColor: isOn ? colors.success : '#BDBDBD' }]} />
            <Text style={[styles.statusBadgeText, { color: isOn ? colors.success : colors.textMuted }]}>
              {isOn ? resolvedStatusOn : resolvedStatusOff}
            </Text>
          </View>
        </View>
      ) : null}

      {/* ─── DIAGRAM CANVAS ─── */}
      <View style={styles.canvas}>
        {/* LIGHT BEAM (Animated cone projecting down) */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.lightBeamOuter,
            {
              borderBottomColor: beamConeColor,
              opacity: beamOpacity,
              transform: [{ scaleY: beamScaleY }],
            },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.lightBeamInner,
            {
              borderBottomColor: beamConeColor,
              opacity: beamOpacity,
              transform: [{ scaleY: beamScaleY }],
            },
          ]}
        />

        {/* GROUND ILLUMINATION POOL */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.groundPool,
            {
              backgroundColor: groundPoolColor,
              opacity: beamOpacity,
            },
          ]}
        />

        {/* GROUND PAVEMENT LINE */}
        <View style={styles.groundLine} />
        <View style={styles.groundBasePedestal} />

        {/* VERTICAL STREETLIGHT POLE */}
        <View style={styles.poleContainer}>
          {/* Main vertical mast bar */}
          <View style={styles.mainPoleBar} />
          {/* Subtle pole highlight for metallic depth */}
          <View style={styles.poleHighlight} />

          {/* Diagonal structural strut */}
          {/* <View style={styles.poleStrut} /> */}

          {/* Curved Mast Arm */}
          <View style={styles.poleArm} />

          {/* Luminaire Mounting Bracket */}
          <View style={styles.luminaireBracket} />

          {/* LUMINAIRE FIXTURE (Lamp Head) */}
          <View style={styles.luminaireHead}>
            {/* Top heat sink fin ridges */}
            <View style={styles.luminaireRidge} />

            {/* LED Glass Lens Emitter */}
            <Animated.View
              style={[
                styles.luminaireEmitter,
                { backgroundColor: bulbColorInterpolated },
              ]}
            />
          </View>

          {/* GLOW HALO (Concentric Auras around head) */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.glowHaloOuter,
              {
                backgroundColor: bulbHaloOuter,
                opacity: beamOpacity,
              },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.glowHaloInner,
              {
                backgroundColor: bulbHaloInner,
                opacity: beamOpacity,
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
};

const getStyles = (colors, isDark) =>
  StyleSheet.create({
    cardContainer: {
      backgroundColor: colors.surface,
      borderRadius: Roundness.lg,
      paddingTop: Spacing.md,
      paddingBottom: Spacing.md,
      paddingHorizontal: Spacing.md,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.35 : 0.08,
      shadowRadius: 8,
      elevation: 3,
      marginVertical: Spacing.xs,
      position: 'relative',
    },
    cardContainerOn: {
      borderColor: 'rgba(0, 176, 96, 0.3)',
    },
    cardContainerOff: {
      borderColor: colors.border,
    },
    headerRow: {
      width: '100%',
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: Spacing.xs,
      paddingHorizontal: Spacing.xs,
      zIndex: 10,
    },
    titleText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      letterSpacing: 0.5,
    },

    // Top Right Status Badge Position
    topRightStatusContainer: {
      position: 'absolute',
      top: 12,
      right: 14,
      zIndex: 10,
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 16,
      borderWidth: 1.2,
    },
    statusBadgeOn: {
      backgroundColor: colors.successBg || 'rgba(0, 176, 96, 0.12)',
      borderColor: 'rgba(0, 176, 96, 0.25)',
    },
    statusBadgeOff: {
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : 'rgba(239, 68, 68, 0.08)',
      borderColor: 'rgba(239, 68, 68, 0.2)',
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      marginRight: 6,
    },
    statusBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.5,
    },

    // Canvas Container
    canvas: {
      width: '100%',
      height: 155,
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'flex-end',
    },

    // Ground Elements
    groundLine: {
      position: 'absolute',
      bottom: 10,
      width: '70%',
      height: 3,
      backgroundColor: isDark ? '#334155' : '#CBD5E1',
      borderRadius: 1.5,
      zIndex: 2,
    },
    groundBasePedestal: {
      position: 'absolute',
      bottom: 10,
      left: '32%',
      width: 22,
      height: 6,
      backgroundColor: isDark ? '#475569' : '#94A3B8',
      borderRadius: 2,
      zIndex: 3,
    },

    // Pole Framework
    poleContainer: {
      position: 'absolute',
      left: '32%',
      bottom: 12,
      width: 90,
      height: 120,
      zIndex: 5,
    },
    mainPoleBar: {
      position: 'absolute',
      bottom: 0,
      left: 7,
      width: 5,
      height: 115,
      backgroundColor: '#64748B',
      borderTopLeftRadius: 2.5,
      borderTopRightRadius: 1,
    },
    poleHighlight: {
      position: 'absolute',
      bottom: 0,
      left: 9,
      width: 1.5,
      height: 115,
      backgroundColor: '#94A3B8',
    },
    // poleStrut: {
    //   position: 'absolute',
    //   top: 24,
    //   left: 10,
    //   width: 16,
    //   height: 2.5,
    //   backgroundColor: '#64748B',
    //   transform: [{ rotate: '40deg' }],
    // },
    poleArm: {
      position: 'absolute',
      top: 2,
      left: 7,
      width: 44,
      height: 24,
      borderTopWidth: 4.5,
      borderRightWidth: 4.5,
      borderColor: '#64748B',
      borderTopRightRadius: 18,
    },
    luminaireBracket: {
      position: 'absolute',
      top: 20,
      left: 48,
      width: 5,
      height: 6,
      backgroundColor: '#475569',
      borderRadius: 1,
    },
    luminaireHead: {
      position: 'absolute',
      top: 23,
      left: 45,
      width: 32,
      height: 11,
      backgroundColor: '#334155',
      borderTopLeftRadius: 3,
      borderTopRightRadius: 7,
      borderBottomLeftRadius: 2,
      borderBottomRightRadius: 5,
      justifyContent: 'flex-end',
      alignItems: 'center',
      zIndex: 6,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 2,
      elevation: 2,
    },
    luminaireRidge: {
      position: 'absolute',
      top: 1,
      left: 4,
      right: 4,
      height: 1.5,
      backgroundColor: '#64748B',
      borderRadius: 1,
    },
    luminaireEmitter: {
      width: 24,
      height: 4,
      borderBottomLeftRadius: 2,
      borderBottomRightRadius: 2,
      marginBottom: 0.5,
    },

    // Glow Halos
    glowHaloOuter: {
      position: 'absolute',
      top: 6,
      left: 33,
      width: 56,
      height: 46,
      borderRadius: 25,
      zIndex: 4,
    },
    glowHaloInner: {
      position: 'absolute',
      top: 13,
      left: 41,
      width: 40,
      height: 32,
      borderRadius: 18,
      zIndex: 4,
    },

    // Light Cones
    lightBeamOuter: {
      position: 'absolute',
      bottom: 12,
      left: '32%',
      marginLeft: 15,
      width: 0,
      height: 0,
      borderLeftWidth: 46,
      borderRightWidth: 46,
      borderBottomWidth: 108,
      borderLeftColor: 'transparent',
      borderRightColor: 'transparent',
      transform: [{ rotate: '180deg' }],
      zIndex: 1,
    },
    lightBeamInner: {
      position: 'absolute',
      bottom: 12,
      left: '32%',
      marginLeft: 26,
      width: 0,
      height: 0,
      borderLeftWidth: 35,
      borderRightWidth: 35,
      borderBottomWidth: 108,
      borderLeftColor: 'transparent',
      borderRightColor: 'transparent',
      transform: [{ rotate: '180deg' }],
      zIndex: 1,
    },

    // Ground Light Pool
    groundPool: {
      position: 'absolute',
      bottom: 6,
      left: '32%',
      marginLeft: 18,
      width: 90,
      height: 11,
      borderRadius: 5.5,
      zIndex: 2,
    },
  });

export default StreetlightDiagram;
