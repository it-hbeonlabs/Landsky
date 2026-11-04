import {
  Ionicons,
  MaterialCommunityIcons as MaterialDesignIcons,
  MaterialIcons,
} from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useMemo, useState, useEffect, useRef } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import BrightnessControl from '../../components/BrightnessControl';
import StreetlightDiagram from '../../components/StreetlightDiagram';
import { Roundness } from '../../constants/layout';
import { Spacing } from '../../constants/spacing';
import { useApp } from '../../context/AppContext';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { apiFetchAllTelemetry } from '../../services/api';

// Custom Scaled Streetlight Icon Component
const MiniStreetlightIcon = ({ isOn = true, bgColor }) => {
  const { colors } = useTheme();

  const bulbColor = isOn ? '#FFD54F' : '#94A3B8';
  const resolvedBg = bgColor || colors.surfaceDark;

  const styles = getStyles(colors);

  return (
    <View
      style={[
        styles.miniIconContainer,
        { backgroundColor: resolvedBg },
      ]}
    >
      <View style={styles.miniPoleGraphic}>
        <View style={styles.miniMainPoleBar} />
        <View style={styles.miniPoleArm} />
        <View style={styles.miniLampHead} />
        <View
          style={[
            styles.miniGlowingBulb,
            { backgroundColor: bulbColor },
          ]}
        />
      </View>
    </View>
  );
};

// Custom Scaled Gateway Icon Component
const MiniGatewayIcon = ({ isOn = true, bgColor }) => {
  const { colors } = useTheme();

  const indicatorColor = isOn ? '#4CAF50' : '#94A3B8';
  const resolvedBg = bgColor || colors.surfaceDark;

  const styles = getStyles(colors);

  return (
    <View
      style={[
        styles.miniIconContainer,
        { backgroundColor: resolvedBg },
      ]}
    >
      <View style={styles.miniGatewayGraphic}>
        <View style={styles.miniGatewayBody} />
        <View style={styles.miniGatewayAntenna} />

        <View style={styles.miniLedRow}>
          <View
            style={[
              styles.miniLedDot,
              { backgroundColor: indicatorColor },
            ]}
          />
          <View
            style={[
              styles.miniLedDot,
              { backgroundColor: '#94A3B8' },
            ]}
          />
        </View>
      </View>
    </View>
  );
};

export const AdminDashboardScreen = () => {
  const {
    streetlights,
    user,
    notifications,
    refreshAssets,
    toggleAllLights,
    updateAllLightsBrightness,
    changeAllLightsColor,
  } = useApp();

  const { t } = useTranslation();
  const navigation = useNavigation();
  const { colors, isDark } = useTheme();

  const styles = getStyles(colors);

  // ---------------------------------------------------------
  // Notifications
  // ---------------------------------------------------------

  const hasUnreadNotifications = useMemo(() => {
    return notifications.some((n) => !n.read);
  }, [notifications]);

  // ---------------------------------------------------------
  // Project State
  // ---------------------------------------------------------

  const [projectsCount, setProjectsCount] = useState(3);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [projectName, setProjectName] = useState('');

  // ---------------------------------------------------------
  // Overview Metrics
  // ---------------------------------------------------------

  const activeLights = useMemo(
    () =>
      streetlights.filter(
        (s) => !s.isGateway && (s.connectionStatus === 'on' || s.connectionStatus === 'ON')
      ).length,
    [streetlights]
  );

  const onlineLightsON = useMemo(
    () =>
      streetlights.filter(
        (s) => !s.isGateway && (s.connectionStatus === 'on' || s.connectionStatus === 'ON') && s.status === 'ON'
      ).length,
    [streetlights]
  );

  const onlineLightsOFF = useMemo(
    () =>
      streetlights.filter(
        (s) => !s.isGateway && (s.connectionStatus === 'on' || s.connectionStatus === 'ON') && (s.status === 'OFF' || !s.status)
      ).length,
    [streetlights]
  );

  const offlineLights = useMemo(
    () =>
      streetlights.filter(
        (s) => !s.isGateway && (s.connectionStatus === 'off' || s.connectionStatus === 'OFF' || !s.connectionStatus)
      ).length,
    [streetlights]
  );

  const totalLights = useMemo(
    () =>
      streetlights.filter((s) => !s.isGateway).length,
    [streetlights]
  );

  const totalGateways = useMemo(
    () =>
      streetlights.filter((s) => s.isGateway).length,
    [streetlights]
  );

  const faultyLightsCount = useMemo(
    () =>
      streetlights.filter((s) => {
        if (s.isGateway) return false;
        if (!s.faultStatus) return false;
        const fs = String(s.faultStatus).trim().toLowerCase();
        return fs !== 'normal' && fs !== 'active' && fs !== 'ok' && fs !== '0' && fs !== 'false' && fs !== 'null' && fs !== 'undefined' && fs !== '';
      }).length,
    [streetlights]
  );

  const totalPowerSaved = useMemo(() => {
    return streetlights
      .filter((s) => !s.isGateway)
      .reduce((sum, d) => sum + (d.totalPowerSavedKwh || 0), 0);
  }, [streetlights]);

  const co2SavedKg = useMemo(() => {
    return totalPowerSaved * 0.85; // 0.85 kg CO2 per kWh
  }, [totalPowerSaved]);

  const treesPlanted = useMemo(() => {
    return co2SavedKg / 21.77; // ~21.77 kg CO2 absorbed per tree per year
  }, [co2SavedKg]);

  const [realTimeOperatingHours, setRealTimeOperatingHours] = useState(0);

  useEffect(() => {
    let active = true;
    const fetchRealTimeOperatingHours = async () => {
      try {
        const telemetryData = await apiFetchAllTelemetry();
        if (!active) return;
        
        const lights = streetlights.filter((s) => !s.isGateway);
        let sum = 0;
        lights.forEach((light) => {
          const ttsId = light.ttsDeviceId || light.id || light.name;
          const cleanId = ttsId ? String(ttsId).replace(/-/g, '') : '';
          const item = (telemetryData && typeof telemetryData === 'object')
            ? (telemetryData[ttsId] || telemetryData[cleanId] || (light.id && telemetryData[light.id]) || (light.name && telemetryData[light.name]))
            : null;
          const tel = item || light.telemetry;
          const opHours = parseFloat(
            tel?.operating_time_hours ||
            tel?.operatingTime ||
            tel?.operating_time ||
            tel?.lamp_on_time_hours ||
            0
          );
          sum += !isNaN(opHours) ? opHours : 0;
        });
        setRealTimeOperatingHours(sum);
      } catch (err) {
        console.log("Error fetching real time telemetry:", err);
      }
    };

    fetchRealTimeOperatingHours();
    // Refresh telemetry every 10 seconds to keep it "Real Time"
    const interval = setInterval(fetchRealTimeOperatingHours, 10000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [streetlights]);

  const fallbackOperatingHours = useMemo(() => {
    return streetlights
      .filter((s) => !s.isGateway)
      .reduce((sum, light) => {
        const opHours = parseFloat(
          light.telemetry?.operating_time_hours ||
          light.telemetry?.operatingTime ||
          light.telemetry?.operating_time ||
          light.telemetry?.lamp_on_time_hours ||
          0
        );
        return sum + (!isNaN(opHours) ? opHours : 0);
      }, 0);
  }, [streetlights]);

  const effectiveOperatingHours = realTimeOperatingHours > 0 ? realTimeOperatingHours : fallbackOperatingHours;

  const totalPowerConsumption = useMemo(() => {
    // Formula matching website Dashboard: Total operating hours * 100 Watt (0.1 kW) - power saved (kWh)
    const maxPossiblePowerKwh = (100.0 * effectiveOperatingHours) / 1000.0;
    let actualConsumption = Math.max(0, maxPossiblePowerKwh - totalPowerSaved);

    // Fallback to provide a realistic non-zero value if totalOperatingHours from live telemetry is missing/zero
    if (actualConsumption === 0 && totalPowerSaved > 0) {
      actualConsumption = totalPowerSaved * 1.5;
    }

    return actualConsumption;
  }, [effectiveOperatingHours, totalPowerSaved]);

  // ---------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------

  const handleNotificationPress = () => {
    navigation.navigate('Notifications');
  };

  // ---------------------------------------------------------
  // Project Handlers
  // ---------------------------------------------------------

  const handleAddProject = () => {
    setShowProjectModal(true);
  };

  const handleAddProjectSubmit = () => {
    if (!projectName.trim()) {
      Alert.alert(
        t('validationError'),
        t('pleaseEnterProjectName')
      );
      return;
    }

    setProjectsCount((prev) => prev + 1);

    Alert.alert(
      t('success'),
      `${t('projectCreatedSuccess')} ("${projectName}")`
    );

    setProjectName('');
    setShowProjectModal(false);
  };

  // ---------------------------------------------------------
  // Greeting
  // ---------------------------------------------------------

  const getGreeting = () => {
    const hrs = new Date().getHours();

    if (hrs < 12) {
      return t('goodMorning');
    }

    if (hrs < 17) {
      return t('goodAfternoon');
    }

    return t('goodEvening');
  };

  const displayName = user
    ? user.name
    : t('User');

  // ---------------------------------------------------------
  // ---------------------------------------------------------
  // Light Controls
  // ---------------------------------------------------------

  const [lightColor, setLightColor] = useState('White');
  const [showColorDropdown, setShowColorDropdown] = useState(false);

  /*
   * Get ALL streetlights.
   */
  const targetLights = useMemo(() => {
    return streetlights.filter(
      (light) => !light.isGateway
    );
  }, [streetlights]);

  // Note: Light Type is controlled strictly manually by user (default: White, never overwritten automatically)

  /*
   * A system is considered ON when at least one streetlight is ON.
   */
  const isAllOn = useMemo(() => {
    if (targetLights.length === 0) {
      return false;
    }

    return targetLights.some(
      (light) => light.status === 'ON'
    );
  }, [targetLights]);

  const hasConnectedLights = targetLights.length > 0;

  /*
   * Calculate average brightness of all ON lights.
   */
  const avgBrightness = useMemo(() => {
    if (targetLights.length === 0) return 0;
    const onLights = targetLights.filter((l) => l.status === 'ON');
    if (onLights.length === 0) return 0;
    let sum = 0;
    onLights.forEach((l) => {
      sum += parseInt(l.brightness || '0', 10);
    });
    return Math.round(sum / onLights.length);
  }, [targetLights]);

  const [sliderValue, setSliderValue] = useState(avgBrightness);

  useEffect(() => {
    setSliderValue(avgBrightness);
  }, [avgBrightness]);

  const allOffline = useMemo(() => {
    if (targetLights.length === 0) return false;
    return targetLights.every(
      (light) => 
        light.connectionStatus === 'off' || 
        light.connectionStatus === 'OFF' || 
        light.connectionStatus === 'offline' || 
        !light.connectionStatus
    );
  }, [targetLights]);

  // Real device state globally based on actual telemetry
  const isRealAnyOn = useMemo(() => {
    if (targetLights.length === 0) return false;
    return targetLights.some((light) => {
      const isOff =
        light.connectionStatus === 'off' ||
        light.connectionStatus === 'OFF' ||
        light.connectionStatus === 'offline' ||
        !light.connectionStatus;
      if (isOff) return false;
      if (light.realStatus !== undefined) {
        return light.realStatus === 'ON';
      }
      if (light.telemetry?.brightness_percent !== undefined) {
        return Number(light.telemetry.brightness_percent) > 0;
      }
      return light.status === 'ON';
    });
  }, [targetLights]);

  const [pendingAllAck, setPendingAllAck] = useState(null); // null | 'ON' | 'OFF'
  const pendingAllTimeoutRef = useRef(null);

  // Once real devices acknowledge via telemetry, clear pendingAllAck
  useEffect(() => {
    if (!pendingAllAck) return;
    if (pendingAllAck === 'ON' && isRealAnyOn) {
      setPendingAllAck(null);
      if (pendingAllTimeoutRef.current) clearTimeout(pendingAllTimeoutRef.current);
    } else if (pendingAllAck === 'OFF' && !isRealAnyOn) {
      setPendingAllAck(null);
      if (pendingAllTimeoutRef.current) clearTimeout(pendingAllTimeoutRef.current);
    }
  }, [pendingAllAck, isRealAnyOn]);

  // Rapid polling while awaiting real device Acknowledgement so app receives it immediately
  useEffect(() => {
    if (!pendingAllAck) return;

    // Immediately trigger refreshAssets
    refreshAssets();

    const fastInterval = setInterval(() => {
      refreshAssets();
    }, 600);

    return () => {
      clearInterval(fastInterval);
    };
  }, [pendingAllAck, refreshAssets]);

  useEffect(() => {
    return () => {
      if (pendingAllTimeoutRef.current) clearTimeout(pendingAllTimeoutRef.current);
    };
  }, []);

  // Global diagram state strictly updates on real device Acknowledgement
  const diagramAllOn = useMemo(() => {
    if (allOffline) return false;
    if (pendingAllAck === 'ON') return false; // Waiting for real device acknowledgement that they turned ON -> stay OFF
    if (pendingAllAck === 'OFF') return true;  // Waiting for real device acknowledgement that they turned OFF -> stay ON
    return isRealAnyOn;
  }, [allOffline, pendingAllAck, isRealAnyOn]);

  /*
   * Toggle ALL streetlights. Button changes immediately; diagram waits for Acknowledgement.
   */
  const handleToggleAllLights = () => {
    if (targetLights.length === 0) {
      Alert.alert(
        t('error', { defaultValue: 'Error' }),
        'No lights Found'
      );
      return;
    }

    const targetStatus = isAllOn ? 'OFF' : 'ON';

    if (targetStatus === 'ON' && allOffline) {
      Alert.alert('Offline', 'Cannot turn on lights because all lights are currently offline.');
      return;
    }

    setPendingAllAck(targetStatus);

    if (pendingAllTimeoutRef.current) clearTimeout(pendingAllTimeoutRef.current);
    pendingAllTimeoutRef.current = setTimeout(() => {
      setPendingAllAck(null);
    }, 45000);

    toggleAllLights(
      lightColor,
      targetStatus
    );
  };

  /*
   * Change color of ALL streetlights.
   */
  const handleSelectLightColor = async (colorOption) => {
    setLightColor(colorOption);
    setShowColorDropdown(false);

    if (targetLights.length === 0) {
      Alert.alert(
        t('error', { defaultValue: 'Error' }),
        'No lights Found'
      );
      return;
    }

    try {
      await changeAllLightsColor(colorOption);
    } catch (err) {
      console.log('Error changing all lights color:', err);
    }
  };

  // ---------------------------------------------------------
  // Overview Metrics
  // ---------------------------------------------------------

  const overviewMetrics = useMemo(
    () => [
      {
        id: 'districts',
        label: t('totalDistricts', { defaultValue: 'Total Districts' }),
        value: '13',
        icon: 'map-outline',
        iconColor: colors.text,
        bgColor: colors.surfaceDark,
      },
      {
        id: 'nagarpalikas',
        label: t('totalNagarpalikas', { defaultValue: 'Total Nagarpalikas' }),
        value: '5',
        icon: 'business-outline',
        iconColor: colors.text,
        bgColor: colors.surfaceDark,
      },
      {
        id: 'wards',
        label: t('totalWards', { defaultValue: 'Total Wards' }),
        value: '9',
        icon: 'location-outline',
        iconColor: colors.text,
        bgColor: colors.surfaceDark,
      },
      {
        id: 'gateways',
        label: t('totalGateways', { defaultValue: 'Total Gateways' }),
        value: totalGateways,
        // sub: 'Active network nodes',
        icon: 'wifi-outline',
        iconColor: colors.success,
        bgColor: colors.successBg,
      },
      {
        id: 'lights',
        label: t('totalLights', { defaultValue: 'Total Lights' }),
        value: totalLights,
        icon: 'bulb-outline',
        iconColor: colors.text,
        bgColor: colors.surfaceDark,
      },
      {
        id: 'faulty',
        label: t('faultyLights', { defaultValue: 'Faulty Lights' }),
        value: faultyLightsCount,
        icon: 'warning-outline',
        iconColor: '#F59E0B',
        bgColor: 'rgba(245, 158, 11, 0.1)',
      },
      {
        id: 'active',
        label: t('onlineLights', { defaultValue: 'Online Lights' }),
        value: activeLights,
        onValue: onlineLightsON,
        offValue: onlineLightsOFF,
        sub: 'Live status',
        icon: 'checkmark-circle-outline',
        iconColor: colors.success,
        bgColor: colors.successBg,
      },
      {
        id: 'offline',
        label: t('offlineLights', { defaultValue: 'Offline Lights' }),
        value: offlineLights,
        icon: 'alert-circle-outline',
        iconColor: colors.danger,
        bgColor: colors.dangerBg,
      },
      {
        id: 'totalPowerSaved',
        label: t('totalPowerSaved', { defaultValue: 'Total Power Saved' }),
        value: `${totalPowerSaved.toFixed(2)} kWh`,
        // sub: 'Energy conserved',
        icon: 'energy-savings-leaf',
        iconFamily: 'MaterialIcons',
        iconColor: '#55b449ff',
        bgColor: 'rgba(113, 223, 135, 0.22)',
      },
      {
        id: 'co2Reduced',
        label: t('co2Reduced', { defaultValue: 'CO2 Reduced' }),
        value: `${co2SavedKg.toFixed(2)} kg`,
        // sub: 'Carbon footprint',
        icon: 'cloud-outline',
        iconColor: '#10B981',
        bgColor: 'rgba(16, 185, 129, 0.1)',
      },
      {
        id: 'equivalentTrees',
        label: t('equivalentTrees', { defaultValue: 'Equivalent Trees' }),
        value: `${treesPlanted.toFixed(1)}`,
        // sub: 'Trees planted',
        icon: 'leaf-outline',
        iconColor: '#10B981',
        bgColor: 'rgba(16, 185, 129, 0.1)',
      },
      {
        id: 'totalPowerConsumed',
        label: t('totalPowerConsumed', { defaultValue: 'Total Power Consumed' }),
        value: `${totalPowerConsumption.toFixed(2)} kWh`,
        icon: 'lightbulb-on-70',
        iconFamily: 'MaterialDesignIcons',
        iconColor: '#EF4444',
        bgColor: 'rgba(239, 68, 68, 0.1)',
      },
    ],
    [
      t,
      totalGateways,
      totalLights,
      activeLights,
      offlineLights,
      colors,
      onlineLightsON,
      onlineLightsOFF,
      totalPowerSaved,
      co2SavedKg,
      treesPlanted,
      totalPowerConsumption,
      faultyLightsCount,
    ]
  );

  // ---------------------------------------------------------
  // Light Control UI State
  // ---------------------------------------------------------

  const gatewayButtonColor = isAllOn
      ? colors.danger
      : colors.success;

  const gatewayButtonBackground = isAllOn
      ? colors.dangerBg
      : colors.successBg;

  const gatewayButtonBorder = isAllOn
      ? colors.danger
      : colors.success;

  const gatewayButtonText = isAllOn
      ? t('turnAllOff', { defaultValue: 'Turn All OFF' })
      : t('turnAllOn', { defaultValue: 'Turn All ON' });

  // ---------------------------------------------------------
  // Render
  // ---------------------------------------------------------

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle={
          isDark ? 'light-content' : 'dark-content'
        }
        backgroundColor={colors.primary}
      />

      {/* Header */}
      <View style={styles.cleanHeader}>
        <View style={styles.headerLeft}>
          <Image
            source={
              user?.avatar
                ? { uri: user.avatar }
                : require('../../../assets/Profile.jpeg')
            }
            style={styles.headerAvatar}
          />

          <View>
            <Text style={styles.greetingText}>
              {getGreeting()}
            </Text>

            <Text style={styles.usernameText}>
              {t(displayName)}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={handleNotificationPress}
          style={({ pressed }) => [
            styles.notificationCircle,
            pressed && {
              opacity: 0.7,
              transform: [{ scale: 0.96 }],
            },
          ]}
        >
          <Ionicons
            name="notifications-outline"
            size={22}
            color={colors.text}
          />

          {hasUnreadNotifications && (
            <View style={styles.badgeDot} />
          )}
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Overview */}
        <View style={styles.overviewSection}>
          <Text style={styles.sectionTitle}>
            {t('overview')}
          </Text>

          <View style={styles.overviewGrid}>
            {overviewMetrics.map((metric) => (
              <Pressable
                key={metric.id}
                style={({ pressed }) => [
                  styles.overviewCard,
                  metric.id === 'active' && { width: '65.5%', padding: 0, flexDirection: 'row', overflow: 'hidden' },
                  pressed && {
                    opacity: 0.8,
                    transform: [{ scale: 0.98 }],
                  },
                ]}
                onPress={() => {
                  if (metric.id === 'districts') {
                    navigation.navigate('AddressScreen');
                  } else if (metric.id === 'nagarpalikas') {
                    navigation.navigate('NagarpalikasScreen', { districtId: 'ALL' });
                  } else if (metric.id === 'wards') {
                    navigation.navigate('WardsScreen', { nagarpalikaId: 'ALL' });
                  } else if (metric.id === 'gateways') {
                    navigation.navigate('GatewayScreen');
                  } else if (metric.id === 'lights') {
                    navigation.navigate(
                      'StreetlightScreen',
                      {
                        statusFilter: 'ALL',
                      }
                    );
                  } else if (
                    metric.id === 'active'
                  ) {
                    navigation.navigate(
                      'StreetlightScreen',
                      {
                        statusFilter: 'ON',
                      }
                    );
                  } else if (
                    metric.id === 'offline'
                  ) {
                    navigation.navigate(
                      'StreetlightScreen',
                      {
                        statusFilter: 'OFF',
                      }
                    );
                  } else if (
                    metric.id === 'faulty'
                  ) {
                    navigation.navigate(
                      'StreetlightScreen',
                      {
                        statusFilter: 'FAULTY',
                      }
                    );
                  }
                }}
              >
                {metric.id === 'active' ? (
                  <>
                    <View style={{ width: '60%', padding: Spacing.sm, paddingLeft: Spacing.md, justifyContent: 'center' }}>
                      <View style={{ width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', backgroundColor: metric.bgColor, marginBottom: 8 }}>
                        <Ionicons name={metric.icon} size={22} color={metric.iconColor} />
                      </View>
                      <Text style={styles.overviewValue}>{metric.value}</Text>
                      <Text style={styles.overviewLabel}>{metric.label}</Text>
                    </View>
                    <View style={{ width: '40%', borderLeftWidth: 1, borderLeftColor: colors.border }}>
                      <View style={{ flex: 1, borderBottomWidth: 1, borderBottomColor: colors.border, justifyContent: 'center', alignItems: 'center' }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.success, marginBottom: 2 }}>{t('statusOn', { defaultValue: 'ON' })}</Text>
                        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{metric.onValue}</Text>
                      </View>
                      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted, marginBottom: 2 }}>{t('statusOff', { defaultValue: 'OFF' })}</Text>
                        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{metric.offValue}</Text>
                      </View>
                    </View>
                  </>
                ) : (
                  <>
                    {metric.id === 'gateways' ? (
                      <MiniGatewayIcon
                        isOn={true}
                        bgColor={colors.successBg}
                      />
                    ) : metric.id === 'lights' ? (
                      <MiniStreetlightIcon
                        isOn={true}
                        bgColor={colors.surfaceDark}
                      />
                    ) : (
                      <View
                        style={[
                          styles.overviewIconContainer,
                          {
                            backgroundColor:
                              metric.bgColor,
                          },
                        ]}
                      >
                        {metric.iconFamily === 'MaterialCommunityIcons' ||
                        metric.iconFamily === 'MaterialDesignIcons' ? (
                          <MaterialDesignIcons
                            name={metric.icon}
                            size={22}
                            color={metric.iconColor}
                          />
                        ) : metric.iconFamily === 'MaterialIcons' ? (
                          <MaterialIcons
                            name={metric.icon}
                            size={22}
                            color={metric.iconColor}
                          />
                        ) : (
                          <Ionicons
                            name={metric.icon}
                            size={22}
                            color={metric.iconColor}
                          />
                        )}
                      </View>
                    )}

                    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
                      <Text style={styles.overviewValue} numberOfLines={1} adjustsFontSizeToFit>
                        {metric.value}
                      </Text>

                      <Text style={styles.overviewLabel} numberOfLines={1} adjustsFontSizeToFit>
                        {metric.label}
                      </Text>
                      
                      {metric.sub ? (
                        <Text style={[styles.overviewLabel, { marginTop: 4, fontSize: 10, color: colors.textMuted }]} numberOfLines={1}>
                          {metric.sub}
                        </Text>
                      ) : null}
                    </View>
                  </>
                )}
              </Pressable>
            ))}
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActionSection}>
          <Text style={styles.sectionTitle}>
            {t('quickActions', {
              defaultValue: 'Quick Actions',
            })}
          </Text>

          <View style={styles.quickActionsRow}>
            {/* Add Gateway */}
            <Pressable
              onPress={() =>
                navigation.navigate('Scanner', {
                  mode: 'gateway',
                })
              }
              style={({ pressed }) => [
                styles.quickActionCard,
                pressed &&
                  styles.quickActionCardPressed,
              ]}
            >
              <MiniGatewayIcon
                isOn={true}
                bgColor={colors.successBg}
              />

              <Text style={styles.quickActionLabel}>
                {t('addGateway', {
                  defaultValue: 'Add Gateway',
                })}
              </Text>
            </Pressable>

            {/* Add Streetlight */}
            <Pressable
              onPress={() =>
                navigation.navigate('Scanner', {
                  mode: 'streetlight',
                })
              }
              style={({ pressed }) => [
                styles.quickActionCard,
                pressed &&
                  styles.quickActionCardPressed,
              ]}
            >
              <MiniStreetlightIcon
                isOn={true}
                bgColor={colors.surfaceDark}
              />

              <Text style={styles.quickActionLabel}>
                {t('addLight', {
                  defaultValue: 'Add Light',
                })}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Light Controls */}
        <View style={styles.quickActionSection}>
          <Text style={styles.sectionTitle}>
            {t('lightControls', {
              defaultValue: 'Light Controls',
            })}
          </Text>

          <View style={{ gap: Spacing.md }}>
            <View style={[styles.gatewayControlRow, { flexDirection: 'row', gap: Spacing.sm }]}>
              {/* Light Type Selector */}
              <Pressable
                style={[styles.dropdownButton, { flex: 1, marginTop: 0 }]}
                onPress={() => setShowColorDropdown(true)}
              >
                <View style={styles.dropdownButtonContent}>
                  <Ionicons
                    name={lightColor === 'Warm' ? 'sunny' : 'sunny-outline'}
                    size={22}
                    color={lightColor === 'Warm' ? '#FFA500' : colors.text}
                  />

                  <View style={styles.dropdownTextContainer}>
                    <Text style={styles.dropdownCaption}>
                      {t('lightType', { defaultValue: 'Light Type' })}
                    </Text>

                    <Text
                      style={styles.dropdownButtonText}
                      numberOfLines={1}
                    >
                      {lightColor === 'Warm' ? t('warm', { defaultValue: 'Warm' }) : t('white', { defaultValue: 'White' })}
                    </Text>
                  </View>
                </View>

                <Ionicons
                  name="chevron-down"
                  size={20}
                  color={colors.text}
                />
              </Pressable>

              {/* Turn All ON / OFF */}
              <Pressable
                onPress={handleToggleAllLights}
                style={({ pressed }) => [
                  styles.gatewayPowerButton,
                  { flex: 1, marginTop: 0 },
                  {
                    backgroundColor: gatewayButtonBackground,
                    borderColor: gatewayButtonBorder,
                  },
                  pressed && styles.quickActionCardPressed,
                ]}
              >
                <Ionicons
                  name="power"
                  size={22}
                  color={gatewayButtonColor}
                />

                <View style={styles.powerButtonTextContainer}>
                  <Text
                    style={[
                      styles.powerButtonTitle,
                      {
                        color: gatewayButtonColor,
                      },
                    ]}
                  >
                    {gatewayButtonText}
                  </Text>
                </View>
              </Pressable>
            </View>

            {/* Streetlight Diagram (Global Display based on Real Device Acknowledgement) */}
            <StreetlightDiagram
              isOn={diagramAllOn}
              color={lightColor}
              isOffline={allOffline}
              statusOnText={t('statusOn', { defaultValue: 'ON' })}
              statusOffText={t('statusOff', { defaultValue: 'OFF' })}
            />

            {/* Brightness Control Section */}
            <BrightnessControl
              value={sliderValue}
              onValueChange={(val) => setSliderValue(Math.round(val))}
              isOffline={allOffline}
              offlineMessage="Cannot turn on lights because all lights are currently offline."
              onApply={async (val) => {
                if (targetLights.length === 0) {
                  Alert.alert(
                    t('error', { defaultValue: 'Error' }),
                    'No lights Found'
                  );
                  setSliderValue(0);
                  return;
                }
                const finalVal = Math.round(val);
                const targetState = finalVal > 0 ? 'ON' : 'OFF';
                setPendingAllAck(targetState);

                if (pendingAllTimeoutRef.current) clearTimeout(pendingAllTimeoutRef.current);
                pendingAllTimeoutRef.current = setTimeout(() => {
                  setPendingAllAck(null);
                }, 45000);

                const success = await updateAllLightsBrightness(lightColor, `${finalVal}%`);
                if (success === false) {
                  setPendingAllAck(null);
                  if (pendingAllTimeoutRef.current) clearTimeout(pendingAllTimeoutRef.current);
                  setTimeout(() => setSliderValue(0), 100);
                }
              }}
              isActive={true}
              tintColor={colors.success}
              titleStyle={{ marginBottom: Spacing.xs }}
            />
          </View>
        </View>

      </ScrollView>

      {/* Add Project Modal */}
      <Modal
        visible={showProjectModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() =>
          setShowProjectModal(false)
        }
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {t('addNewProject')}
            </Text>

            <TextInput
              style={styles.modalInput}
              value={projectName}
              onChangeText={setProjectName}
              placeholder={t('enterProjectName')}
              placeholderTextColor={colors.textDark}
              autoFocus={true}
            />

            <View style={styles.modalButtons}>
              <Pressable
                onPress={() => {
                  setProjectName('');
                  setShowProjectModal(false);
                }}
                style={[
                  styles.modalButton,
                  styles.modalButtonCancel,
                ]}
              >
                <Text
                  style={
                    styles.modalButtonTextCancel
                  }
                >
                  {t('cancel')}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleAddProjectSubmit}
                style={[
                  styles.modalButton,
                  styles.modalButtonSave,
                ]}
              >
                <Text
                  style={styles.modalButtonTextSave}
                >
                  {t('save')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>



      {/* Light Type Selection Modal */}
      <Modal
        visible={showColorDropdown}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowColorDropdown(false)}
      >
        <Pressable
          style={styles.dropdownOverlay}
          onPress={() => setShowColorDropdown(false)}
        >
          <Pressable
            style={styles.dropdownModalContainer}
            onPress={(event) => event.stopPropagation()}
          >
            <Text style={styles.modalTitle}>{t('selectLightType', { defaultValue: 'Select Light Type' })}</Text>
            <View>
              {['White', 'Warm'].map((colorOption) => (
                <Pressable
                  key={colorOption}
                  style={[
                    styles.dropdownItem,
                    lightColor === colorOption && styles.dropdownItemSelected,
                  ]}
                  onPress={() => handleSelectLightColor(colorOption)}
                >
                  <View style={styles.gatewayItemContent}>
                    <Ionicons
                      name={colorOption === 'Warm' ? 'sunny' : 'sunny-outline'}
                      size={22}
                      color={colorOption === 'Warm' ? '#FFA500' : colors.text}
                      style={{ marginRight: Spacing.sm }}
                    />
                    <Text
                      style={[
                        styles.dropdownItemText,
                        lightColor === colorOption && {
                          color: colors.accent,
                          fontWeight: '700',
                        },
                      ]}
                    >
                      {colorOption === 'White' ? t('white', { defaultValue: 'White' }) : t('warm', { defaultValue: 'Warm' })}
                    </Text>
                  </View>
                  {lightColor === colorOption && (
                    <Ionicons
                      name="checkmark-circle"
                      size={22}
                      color={colors.accent}
                    />
                  )}
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const getStyles = (colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.primary,
    },

    cleanHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: Spacing.lg,
      paddingTop: 54,
      paddingBottom: Spacing.xs,
      backgroundColor: colors.primary,
    },

    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },

    headerAvatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1.5,
      borderColor: colors.border,
    },

    greetingText: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '600',
    },

    usernameText: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.text,
      marginTop: 2,
    },

    notificationCircle: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surfaceDark,
      borderWidth: 1.2,
      borderColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
      shadowColor: colors.cardShadow,
      shadowOffset: {
        width: 0,
        height: 2,
      },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      elevation: 2,
    },

    badgeDot: {
      position: 'absolute',
      top: 10,
      right: 11,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.danger,
      borderWidth: 1.5,
      borderColor: '#FFFFFF',
    },

    scrollContent: {
      paddingTop: Spacing.xs,
      paddingBottom: 160,
    },

    quickActionSection: {
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.md,
      marginBottom: Spacing.md,
    },

    sectionTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
      marginBottom: Spacing.md,
    },

    quickActionsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: Spacing.sm,
    },

    quickActionCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: Roundness.lg,
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.sm,
      borderWidth: 1.2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.cardShadow,
      shadowOffset: {
        width: 0,
        height: 4,
      },
      shadowOpacity: 0.04,
      shadowRadius: 8,
      elevation: 2,
    },

    quickActionCardPressed: {
      backgroundColor: colors.surfaceDark,
      transform: [{ scale: 0.98 }],
    },

    quickActionIconContainer: {
      width: 46,
      height: 46,
      borderRadius: 23,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: Spacing.sm,
    },

    quickActionLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
      textAlign: 'center',
    },

    // ---------------------------------------------------------
    // Light Controls
    // ---------------------------------------------------------

    gatewayControlRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
      alignItems: 'stretch',
      marginBottom: Spacing.sm,
    },

    dropdownButton: {
      flex: 1,
      minHeight: 64,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceDark,
      borderRadius: Roundness.lg,
      paddingHorizontal: Spacing.sm,
      borderWidth: 1.2,
      borderColor: colors.border,
    },

    dropdownButtonContent: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      minWidth: 0,
    },

    dropdownTextContainer: {
      flex: 1,
      marginLeft: Spacing.xs,
      minWidth: 0,
    },

    dropdownCaption: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textMuted,
      marginBottom: 2,
    },

    dropdownButtonText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },

    gatewayPowerButton: {
      flex: 1,
      minHeight: 64,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: Spacing.sm,
      borderRadius: Roundness.lg,
      borderWidth: 1.2,
    },

    powerButtonTextContainer: {
      flexShrink: 1,
      alignItems: 'flex-start',
    },

    powerButtonTitle: {
      fontSize: 12,
      fontWeight: '800',
    },

    powerButtonSubtitle: {
      fontSize: 10,
      fontWeight: '600',
      marginTop: 2,
    },

    noGatewayContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      padding: Spacing.md,
      borderRadius: Roundness.lg,
      backgroundColor: colors.surfaceDark,
      borderWidth: 1,
      borderColor: colors.border,
    },

    noGatewayText: {
      color: colors.textMuted,
      fontSize: 13,
      fontWeight: '600',
    },

    dropdownOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.xl,
    },

    dropdownModalContainer: {
      width: '100%',
      backgroundColor: colors.surface,
      borderRadius: Roundness.lg,
      padding: Spacing.lg,
      maxHeight: '80%',
    },

    dropdownItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.xs,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },

    dropdownItemSelected: {
      backgroundColor: colors.surfaceDark,
      borderRadius: Roundness.md,
    },

    gatewayItemContent: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },

    dropdownItemText: {
      fontSize: 16,
      color: colors.text,
    },

    dropdownItemSubtitle: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },

    // ---------------------------------------------------------
    // Overview
    // ---------------------------------------------------------

    overviewSection: {
      paddingHorizontal: Spacing.lg,
      marginTop: Spacing.md,
    },

    overviewGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-start', // Use flex-start instead of space-between to avoid huge gaps on incomplete rows
      gap: Spacing.sm,
    },

    overviewCard: {
      width: '31.5%', // roughly 3 cards per row with standard gap
      backgroundColor: colors.surface,
      borderRadius: Roundness.lg,
      padding: Spacing.sm,
      borderWidth: 1.2,
      borderColor: colors.border,
      shadowColor: colors.cardShadow,
      shadowOffset: {
        width: 0,
        height: 4,
      },
      shadowOpacity: 0.04,
      shadowRadius: 8,
      elevation: 2,
    },

    overviewIconContainer: {
      width: 46,
      height: 46,
      borderRadius: 23,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: Spacing.sm,
    },

    overviewValue: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 2,
    },

    overviewLabel: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textMuted,
    },

    // ---------------------------------------------------------
    // Add Project Modal
    // ---------------------------------------------------------

    modalContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
      padding: Spacing.lg,
    },

    modalContent: {
      width: '100%',
      backgroundColor: colors.surface,
      borderRadius: Roundness.xl,
      padding: Spacing.lg,
      borderWidth: 1.2,
      borderColor: colors.border,
      shadowColor: '#000',
      shadowOffset: {
        width: 0,
        height: 10,
      },
      shadowOpacity: 0.1,
      shadowRadius: 20,
      elevation: 10,
    },

    modalTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.text,
      marginBottom: Spacing.md,
    },

    modalInput: {
      height: 48,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Roundness.md,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.lg,
      color: colors.text,
      fontSize: 14,
      backgroundColor: colors.primary,
    },

    modalButtons: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: Spacing.sm,
    },

    modalButton: {
      paddingVertical: 12,
      paddingHorizontal: Spacing.lg,
      borderRadius: Roundness.md,
      justifyContent: 'center',
      alignItems: 'center',
    },

    modalButtonCancel: {
      backgroundColor: colors.primary,
      borderWidth: 1,
      borderColor: colors.border,
    },

    modalButtonSave: {
      backgroundColor: colors.accentDark,
    },

    modalButtonTextCancel: {
      color: colors.text,
      fontWeight: '700',
    },

    modalButtonTextSave: {
      color: '#FFFFFF',
      fontWeight: '700',
    },

    // ---------------------------------------------------------
    // Custom Streetlight Graphic
    // ---------------------------------------------------------

    miniIconContainer: {
      width: 46,
      height: 46,
      borderRadius: 23,
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
      marginBottom: Spacing.sm,
    },

    miniPoleGraphic: {
      width: 24,
      height: 30,
      position: 'relative',
    },

    miniMainPoleBar: {
      width: 2,
      height: 22,
      backgroundColor: '#94A3B8',
      position: 'absolute',
      left: 5,
      bottom: 2,
    },

    miniPoleArm: {
      width: 8,
      height: 5,
      borderTopWidth: 2,
      borderRightWidth: 2,
      borderColor: '#94A3B8',
      borderTopRightRadius: 3,
      position: 'absolute',
      left: 5,
      top: 5,
    },

    miniLampHead: {
      width: 7,
      height: 2.5,
      backgroundColor: '#64748B',
      position: 'absolute',
      left: 10,
      top: 9,
      borderBottomLeftRadius: 1,
      borderBottomRightRadius: 1,
    },

    miniGlowingBulb: {
      width: 2.5,
      height: 2.5,
      borderRadius: 1.25,
      position: 'absolute',
      left: 12,
      top: 11,
    },

    // ---------------------------------------------------------
    // Custom Gateway Graphic
    // ---------------------------------------------------------

    miniGatewayGraphic: {
      width: 24,
      height: 24,
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
    },

    miniGatewayBody: {
      width: 18,
      height: 10,
      backgroundColor: '#64748B',
      borderRadius: 2.5,
      position: 'absolute',
      bottom: 2,
    },

    miniGatewayAntenna: {
      width: 2,
      height: 8,
      backgroundColor: '#94A3B8',
      position: 'absolute',
      top: 2,
      left: 11,
    },

    miniLedRow: {
      flexDirection: 'row',
      gap: 2,
      position: 'absolute',
      bottom: 4,
    },

    miniLedDot: {
      width: 2,
      height: 2,
      borderRadius: 1,
    },
  });

export default AdminDashboardScreen;
