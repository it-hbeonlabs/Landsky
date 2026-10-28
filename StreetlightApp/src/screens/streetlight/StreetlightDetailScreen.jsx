import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Spacing } from '../../constants/spacing';
import { Roundness } from '../../constants/layout';
import { useApp } from '../../context/AppContext';
import { useTranslation } from '../../context/LanguageContext';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import BrightnessControl from '../../components/BrightnessControl';
import * as Location from 'expo-location';
import { reverseGeocodeCoordinates } from '../../services/LocationService';
import { useTheme } from '../../context/ThemeContext';
import { apiFetchDeviceTelemetry, apiFetchColorState } from '../../services/api';


export const StreetlightDetailScreen = () => {
  const route = useRoute();
  const { id } = route.params || {};
  const { user, streetlights, toggleStreetlight, updateStreetlightBrightness, updateStreetlightLocation, changeLightColor } = useApp();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { colors } = useTheme();

  const styles = getStyles(colors);

  // Find the requested streetlight
  const streetlight = streetlights.find(s => s.id === id);

  const [resolvedAddress, setResolvedAddress] = React.useState('N/A');
  const [isUpdatingLocation, setIsUpdatingLocation] = React.useState(false);
  const [liveTelemetry, setLiveTelemetry] = useState(null);
  const [lightColor, setLightColor] = useState('White');
  const [realConnectionStatus, setRealConnectionStatus] = useState(streetlight?.connectionStatus || 'off');
  const [sliderValue, setSliderValue] = useState(parseInt(streetlight?.brightness || '0', 10));
  
  useEffect(() => {
    if (streetlight) {
      setSliderValue(parseInt(streetlight.brightness || '0', 10));
    }
  }, [streetlight?.brightness]);
  // Poll live telemetry from backend every 5 seconds
  useEffect(() => {
    if (!streetlight || streetlight.isGateway) return;

    const ttsId = streetlight.ttsDeviceId || streetlight.id;
    let active = true;

    const fetchTelemetry = async () => {
      try {
        const data = await apiFetchDeviceTelemetry(ttsId);
        if (data && active) {
          setLiveTelemetry(data);
          // Update connection status based on telemetry freshness only if streetlight is not already marked offline
          if (streetlight?.connectionStatus === 'off' || streetlight?.connectionStatus === 'OFF') {
            setRealConnectionStatus('off');
          } else if (data.ts) {
            const age = Date.now() - data.ts;
            setRealConnectionStatus(age < 120000 ? 'on' : 'off');
          }
        }
      } catch (err) {
        console.log('Telemetry poll error:', err);
      }

      try {
        const colorData = await apiFetchColorState(ttsId);
        if (colorData && active && colorData.color) {
          setLightColor(colorData.color === 'warm' || colorData.color === 'yellow' ? 'Warm' : 'White');
        }
      } catch (err) {
        console.log('Color state poll error:', err);
      }
    };

    // Fetch immediately on mount
    fetchTelemetry();

    // Then poll every 2 seconds
    const interval = setInterval(fetchTelemetry, 2000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [streetlight?.id]);

  // Sync connection status from streetlight prop
  useEffect(() => {
    if (streetlight && streetlight.connectionStatus) {
      setRealConnectionStatus(streetlight.connectionStatus);
    }
  }, [streetlight]);

  React.useEffect(() => {
    let active = true;
    const resolveLocation = async () => {
      if (!streetlight) return;
      const loc = streetlight.location || streetlight.gpsLocation;
      if (!loc) {
        if (active) setResolvedAddress('N/A');
        return;
      }

      const isCoordinates =
        loc.toLowerCase().includes('lat') ||
        loc.toLowerCase().includes('lng') ||
        (streetlight.latitude && streetlight.longitude);

      if (isCoordinates) {
        const lat = streetlight.latitude || 23.2599;
        const lng = streetlight.longitude || 77.4126;

        // Fallback Bhopal address based on the EUI/ID to keep it stable
        const idNum = parseInt(streetlight.id.replace(/\D/g, ''), 10) || 1;
        const fallbackAddress = [
          'Arera Colony, Bhopal, Madhya Pradesh, 462016',
          'Maharana Pratap Nagar, Bhopal, Madhya Pradesh, 462011',
          'Kolar Road, Bhopal, Madhya Pradesh, 462042',
          'TT Nagar, Bhopal, Madhya Pradesh, 462003',
          'Ayodhya Bypass, Bhopal, Madhya Pradesh, 462041'
        ][idNum % 5];

        const formatted = await reverseGeocodeCoordinates(lat, lng, fallbackAddress);
        if (active) {
          setResolvedAddress(formatted);
        }
      } else {
        if (active) setResolvedAddress(loc);
      }
    };

    resolveLocation();
    return () => {
      active = false;
    };
  }, [streetlight]);

  const handleUpdateLocation = async () => {
    try {
      setIsUpdatingLocation(true);
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Permission to access location was denied.');
        setIsUpdatingLocation(false);
        return;
      }
      let location = await Location.getCurrentPositionAsync({});
      if (location && location.coords) {
        await updateStreetlightLocation(streetlight.id, location.coords.latitude, location.coords.longitude);
        Alert.alert('Success', 'Location updated successfully and sent to backend.');
      }
    } catch (error) {
      console.log('Error getting location:', error);
      Alert.alert('Error', 'Failed to get current location. Make sure location services are enabled.');
    } finally {
      setIsUpdatingLocation(false);
    }
  };

  const brightnessStr = streetlight?.brightness || '0%';

  if (!streetlight) {
    return (
      <SafeAreaView style={styles.errorContainer}>
        <Ionicons name="warning" size={48} color={colors.danger} />
        <Text style={styles.errorText}>{t('assetNotFound')}</Text>
        <Pressable onPress={() => navigation.goBack()} style={styles.backLink}>
          <Text style={styles.backLinkText}>{t('returnToDashboard')}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const isOnline = streetlight.status === 'ON' && realConnectionStatus !== 'off' && realConnectionStatus !== 'offline';

  const baseTelemetry = liveTelemetry || streetlight.telemetry || {
    input_voltage_V: '',
    input_current_mA: '',
    input_power_W: '',
    input_frequency_Hz: '',
    output_voltage_V: '',
    output_current_mA: '',
    output_power_W: '',
    led_power_W: '',
    internal_temp_C: '',
    power_factor: '',
    lamp_on_time_hours: '',
    operating_time_hours: '',
    total_power_saved_kwh: '',
    fault_status: '',
    lastUpdated: ''
  };

  const rawFault = baseTelemetry.fault_status;
  const normalizedFault = (rawFault === 0 || rawFault === '0' || !rawFault || String(rawFault).toLowerCase() === 'normal' || String(rawFault).toLowerCase() === 'active' || String(rawFault).toLowerCase() === 'ok' || String(rawFault).toLowerCase() === 'false') ? 'Normal' : String(rawFault);

  const telemetry = {
    ...baseTelemetry,
    fault_status: normalizedFault
  };

  const powerSavedRaw = liveTelemetry?.total_power_saved_kwh ?? liveTelemetry?.power_saved_kwh ?? streetlight?.totalPowerSavedKwh ?? telemetry?.total_power_saved_kwh ?? telemetry?.power_saved_kwh ?? 0;
  const powerSavedNum = parseFloat(powerSavedRaw) || 0;
  const powerSavedDisplay = powerSavedNum ? (Number.isInteger(powerSavedNum) ? powerSavedNum.toString() : powerSavedNum.toFixed(2)) : '0';
  const isFaultNormal = telemetry.fault_status === 'Normal';

  return (
    <SafeAreaView style={styles.container}>
      {/* Header section with Name and Serial Number */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
            {t(streetlight.name)}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            EUI: {streetlight.eui || 'N/A'}
          </Text>
        </View>
        <Pressable onPress={() => navigation.navigate('ScheduleScreen', { id: streetlight.id })} style={styles.headerRightButton}>
          <Ionicons name="calendar-outline" size={24} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Connection Status Indicator */}
        <View style={styles.connectionStatusContainer}>
          <View style={[styles.connectionStatusDot, { backgroundColor: realConnectionStatus === 'on' ? colors.success : colors.danger }]} />
          <Text style={styles.connectionStatusText}>
            {realConnectionStatus === 'on' ? t('online', { defaultValue: 'Online' }) : t('offline', { defaultValue: 'Offline' })}
          </Text>
        </View>

        {/* Circular ON/OFF button */}
        <View style={styles.toggleCenterContainer}>
          <Pressable
            onPress={() => {
              if (realConnectionStatus === 'off' && !isOnline) {
                Alert.alert('Offline', 'Cannot turn on the streetlight because it is currently offline.');
                return;
              }
              toggleStreetlight(streetlight.id);
            }}
            style={({ pressed }) => [
              styles.circularButton,
              isOnline ? styles.circularButtonOn : styles.circularButtonOff,
              pressed && styles.circularButtonPressed,
            ]}
          >
            <View style={[styles.innerCircle]}>
              <Ionicons
                name="power"
                size={56}
                color={isOnline ? '#FFFFFF' : colors.textDark}
              />
              <Text style={[styles.switchLabel, isOnline ? styles.switchLabelOn : styles.switchLabelOff]}>
                {isOnline ? t('tapToTurnOff') : t('tapToTurnOn')}
              </Text>
            </View>
          </Pressable>
        </View>

        {/* Status display */}
        <View style={styles.statusBadgeContainer}>
          <View style={[styles.statusBadge, isOnline ? styles.statusBadgeOn : styles.statusBadgeOff]}>
            <View style={[styles.statusDot, { backgroundColor: isOnline ? colors.success : '#BDBDBD' }]} />
            <Text style={[styles.statusText, { color: isOnline ? colors.success : colors.textMuted }]}>
              {t('statusLabel')}: {isOnline ? t('statusOn') : t('statusOff')}
            </Text>
          </View>
        </View>

        {/* Brightness Control Section */}
        <BrightnessControl
          value={sliderValue}
          onValueChange={(value) => setSliderValue(Math.round(value))}
          isOffline={realConnectionStatus === 'off' || realConnectionStatus === 'offline'}
          onApply={async (value) => {
            const finalVal = Math.round(value);
            const success = await updateStreetlightBrightness(
              streetlight.id,
              `${finalVal}%`,
              false
            );
            
            if (success === false) {
               updateStreetlightBrightness(streetlight.id, '0%', true);
               setTimeout(() => setSliderValue(0), 100);
            }
          }}
          isActive={true}
          tintColor={colors.accent}
          titleInside={true}
          titleText={t('brightnessLevel')}
          containerStyle={{ marginBottom: Spacing.xl }}
        />

        {/* LED Color Selection */}
        <View style={styles.colorSection}>
          <View style={styles.colorHeader}>
            <Text style={styles.sectionTitle}>{t('ledColor', { defaultValue: 'LED COLOR' })}</Text>
            <View style={[styles.activeColorBadge, { borderColor: lightColor === 'White' ? colors.accent : '#FFA500' }]}>
              <Ionicons name={lightColor === 'White' ? "snow" : "sunny"} size={12} color={lightColor === 'White' ? colors.accent : '#FFA500'} />
              <Text style={styles.activeColorText}>{lightColor}</Text>
            </View>
          </View>
          <View style={styles.colorButtonsRow}>
            <Pressable
              style={[styles.colorButton, lightColor === 'Warm' && styles.colorButtonActiveWarm]}
              onPress={() => {
                setLightColor('Warm');
                if (streetlight && !streetlight.isGateway) {
                  changeLightColor(streetlight.id, 'Warm');
                }
              }}
            >
              <Ionicons name="sunny" size={20} color={lightColor === 'Warm' ? '#FFA500' : colors.textMuted} />
              <Text style={[styles.colorButtonText, lightColor === 'Warm' && {color: '#FFA500'}]}>{t('warm', { defaultValue: 'Warm' })}</Text>
              <Text style={styles.colorSubText}>3000K</Text>
            </Pressable>
            <Pressable
              style={[styles.colorButton, lightColor === 'White' && styles.colorButtonActiveWhite]}
              onPress={() => {
                setLightColor('White');
                if (streetlight && !streetlight.isGateway) {
                  changeLightColor(streetlight.id, 'White');
                }
              }}
            >
              <Ionicons name="snow" size={20} color={lightColor === 'White' ? colors.accent : colors.textMuted} />
              <Text style={[styles.colorButtonText, lightColor === 'White' && {color: colors.accent}]}>{t('white', { defaultValue: 'White' })}</Text>
              <Text style={styles.colorSubText}>6500K</Text>
            </Pressable>
          </View>
        </View>

        {/* Real-time Telemetry Section */}
        {(user?.role === 'User' || user?.role === 'SuperAdmin') && (
          <View style={{ marginBottom: Spacing.xl }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md }}>
              <Text style={styles.sectionTitle}>{t('realtimeTelemetry', { defaultValue: 'REALTIMETELEMETRY' })}</Text>
              <Text style={{ fontSize: 10, color: colors.textMuted, fontWeight: '600' }}>
                {t('lastUpdated', { defaultValue: 'lastUpdated:' })} {telemetry.lastUpdated}
              </Text>
            </View>

            {/* Input Section */}
            <Text style={styles.telemetrySectionSubTitle}>{t('inputTelemetryAc', { defaultValue: 'Input Telemetry (AC)' })}</Text>
            <View style={styles.telemetryListCard}>
              <View style={styles.telemetryListRow}>
                <Text style={styles.telemetryListLabel}>{t('inputCurrent', { defaultValue: 'Input Current' })}</Text>
                <Text style={styles.telemetryListValue}>{telemetry.input_current_mA || '0'} <Text style={styles.telemetryListUnit}>mA</Text></Text>
              </View>
              <View style={styles.telemetryListRow}>
                <Text style={styles.telemetryListLabel}>{t('inputVoltage', { defaultValue: 'Input Voltage' })}</Text>
                <Text style={styles.telemetryListValue}>{telemetry.input_voltage_V || '0'} <Text style={styles.telemetryListUnit}>Vac</Text></Text>
              </View>
              <View style={styles.telemetryListRow}>
                <Text style={styles.telemetryListLabel}>{t('inputPower', { defaultValue: 'Input Power' })}</Text>
                <Text style={styles.telemetryListValue}>{telemetry.input_power_W || '0'} <Text style={styles.telemetryListUnit}>W</Text></Text>
              </View>
              <View style={[styles.telemetryListRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.telemetryListLabel}>{t('inputFrequency', { defaultValue: 'Input Frequency' })}</Text>
                <Text style={styles.telemetryListValue}>{telemetry.input_frequency_Hz || '0'} <Text style={styles.telemetryListUnit}>Hz</Text></Text>
              </View>
            </View>

            {/* Output Section */}
            <Text style={styles.telemetrySectionSubTitle}>{t('outputTelemetryDc', { defaultValue: 'Output Telemetry (DC)' })}</Text>
            <View style={styles.telemetryListCard}>
              <View style={styles.telemetryListRow}>
                <Text style={styles.telemetryListLabel}>{t('outputCurrent', { defaultValue: 'Output Current' })}</Text>
                <Text style={styles.telemetryListValue}>{telemetry.output_current_mA || '0'} <Text style={styles.telemetryListUnit}>mA</Text></Text>
              </View>
              <View style={styles.telemetryListRow}>
                <Text style={styles.telemetryListLabel}>{t('outputVoltage', { defaultValue: 'Output Voltage' })}</Text>
                <Text style={styles.telemetryListValue}>{telemetry.output_voltage_V || '0'} <Text style={styles.telemetryListUnit}>Vdc</Text></Text>
              </View>
              <View style={[styles.telemetryListRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.telemetryListLabel}>{t('ledOutputPower', { defaultValue: 'Led Output Power' })}</Text>
                <Text style={styles.telemetryListValue}>{telemetry.led_power_W || '0'} <Text style={styles.telemetryListUnit}>W</Text></Text>
              </View>
            </View>

            {/* Extra Info Grid */}
            <View style={styles.extraInfoContainer}>
              <View style={styles.extraInfoRow}>
                <View style={styles.extraInfoCard}>
                  <View style={styles.extraInfoHeader}>
                    <Ionicons name="thermometer-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.extraInfoLabel}>{t('internalTemp', { defaultValue: 'Internal Temp' })}</Text>
                  </View>
                  <Text style={styles.extraInfoValue}>{telemetry.internal_temp_C || '0'}<Text style={styles.extraInfoUnit}>°C</Text></Text>
                </View>
                <View style={styles.extraInfoCard}>
                  <View style={styles.extraInfoHeader}>
                    <Ionicons name="flash-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.extraInfoLabel}>{t('powerFactor', { defaultValue: 'Power Factor' })}</Text>
                  </View>
                  <Text style={styles.extraInfoValue}>{telemetry.power_factor || '0'}</Text>
                </View>
              </View>
              <View style={styles.extraInfoRow}>
                <View style={styles.extraInfoCard}>
                  <View style={styles.extraInfoHeader}>
                    <Ionicons name="time-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.extraInfoLabel}>{t('lampOnTime', { defaultValue: 'Lamp-On Time' })}</Text>
                  </View>
                  <Text style={styles.extraInfoValue}>{telemetry.lamp_on_time_hours || '0'}<Text style={styles.extraInfoUnit}> hrs</Text></Text>
                </View>
                <View style={styles.extraInfoCard}>
                  <View style={styles.extraInfoHeader}>
                    <Ionicons name="analytics-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.extraInfoLabel}>{t('operatingTime', { defaultValue: 'Operating Time' })}</Text>
                  </View>
                  <Text style={styles.extraInfoValue}>{telemetry.operating_time_hours || '0'}<Text style={styles.extraInfoUnit}> hrs</Text></Text>
                </View>
              </View>
              <View style={styles.extraInfoRow}>
                <View style={styles.extraInfoCard}>
                  <View style={styles.extraInfoHeader}>
                    <Ionicons name="leaf-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.extraInfoLabel}>{t('powerSaved', { defaultValue: 'Power Saved' })}</Text>
                  </View>
                  <Text style={styles.extraInfoValue}>{powerSavedDisplay}<Text style={styles.extraInfoUnit}> kWh</Text></Text>
                </View>
                <View style={styles.extraInfoCard}>
                  <View style={styles.extraInfoHeader}>
                    <Ionicons 
                      name={isFaultNormal ? 'checkmark-circle-outline' : 'warning-outline'} 
                      size={14} 
                      color={isFaultNormal ? colors.success : colors.danger} 
                    />
                    <Text style={styles.extraInfoLabel}>{t('faultStatus', { defaultValue: 'Fault Status' })}</Text>
                  </View>
                  <Text 
                    style={[
                      styles.extraInfoValue, 
                      { 
                        color: isFaultNormal ? colors.success : colors.danger,
                        fontSize: 18,
                      }
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {isFaultNormal ? t('normal', { defaultValue: 'Normal' }) : t(telemetry.fault_status.toLowerCase(), { defaultValue: telemetry.fault_status })}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Asset Detailed Metadata Display */}
        <View style={styles.metadataHeaderContainer}>
          <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>{t('streetlightDetails')}</Text>
          {/* <Pressable 
            onPress={handleUpdateLocation} 
            disabled={isUpdatingLocation}
            style={({ pressed }) => [
              styles.updateLocationBtn,
              pressed && { opacity: 0.7 },
              isUpdatingLocation && { opacity: 0.5 }
            ]}
          >
            {isUpdatingLocation ? (
              <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 4 }} />
            ) : (
              <Ionicons name="location" size={14} color="#FFFFFF" />
            )}
            <Text style={styles.updateLocationBtnText}>
              {isUpdatingLocation ? t('updating', { defaultValue: 'Updating...' }) : t('updateLocation', { defaultValue: 'Update Location' })}
            </Text>
          </Pressable> */}
        </View>

        <View style={styles.metadataCard}>
          {/* 1. Streetlight Name */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="hardware-chip-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('streetlightNameLabel') || 'Streetlight Name'}</Text>
            </View>
            <Text style={styles.metaValue}>{streetlight.name || t('na', { defaultValue: 'N/A' })}</Text>
          </View>

          {/* 1.5 Gateway Name */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="business-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('gatewayNameLabel', { defaultValue: 'Gateway Name' })}</Text>
            </View>
            <Text style={styles.metaValue}>{streetlight.gatewayName || t('na', { defaultValue: 'N/A' })}</Text>
          </View>

          {/* 2. EUI */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="barcode-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('euiLabel', { defaultValue: 'EUI' })}</Text>
            </View>
            <Text style={styles.metaValue}>{streetlight.eui || t('na', { defaultValue: 'N/A' })}</Text>
          </View>

          {/* 3. Tenant ID */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="key-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('tenantIdLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{streetlight.tenantId || '1'}</Text>
          </View>

          {/* 4. Pole Number */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="flag-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('poleNumberLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{streetlight.poleNumber || t('na', { defaultValue: 'N/A' })}</Text>
          </View>
          
          {/* 5. Location */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="location-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('location')}</Text>
            </View>
            <Text style={styles.metaValue}>{resolvedAddress}</Text>
          </View>

          {/* 6. Installer Name */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="person-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('installerNameLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{t(streetlight.installer) || t('na', { defaultValue: 'N/A' })}</Text>
          </View>

          {/* 7. Installation Date */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="calendar-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('installedAtLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{streetlight.installedAt || t('na', { defaultValue: 'N/A' })}</Text>
          </View>

          {/* 8. Last Maintenance */}
          <View style={[styles.metaRow, { borderBottomWidth: 0 }]}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="construct-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('lastMaintenance', { defaultValue: 'Last Maintenance' })}</Text>
            </View>
            <Text style={styles.metaValue}>{streetlight.lastMaintenance || t('na', { defaultValue: 'N/A' })}</Text>
          </View>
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
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    backgroundColor: colors.primary,
    borderBottomWidth: 0,
  },
  backButton: {
    padding: Spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
    width: 40,
    height: 40,
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
    marginTop: 1,
    textAlign: 'center',
  },
  headerRightButton: {
    padding: Spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
    width: 40,
    height: 40,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xl * 2,
  },
  connectionStatusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  connectionStatusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 6,
  },
  connectionStatusText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  toggleCenterContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.xl,
  },
  circularButton: {
    width: 180,
    height: 180,
    borderRadius: 90,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    elevation: 8,
  },
  circularButtonOn: {
    backgroundColor: colors.accentDark,
    borderColor: colors.border,
    shadowColor: colors.accentDark,
    shadowRadius: 20,
  },
  circularButtonOff: {
    backgroundColor: colors.surfaceDark,
    borderColor: colors.border,
    shadowColor: '#000000',
    shadowRadius: 10,
  },
  circularButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  innerCircle: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  switchLabel: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: Spacing.sm,
    letterSpacing: 1.2,
  },
  switchLabelOn: {
    color: '#FFFFFF',
  },
  switchLabelOff: {
    color: colors.textDark,
  },
  statusBadgeContainer: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
    borderRadius: Roundness.round,
    borderWidth: 1.2,
  },
  statusBadgeOn: {
    backgroundColor: colors.successBg,
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  statusBadgeOff: {
    backgroundColor: colors.dangerBg,
    borderColor: 'rgba(239, 68, 68, 0.2)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  sectionTitle: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: Spacing.md,
  },
  metadataHeaderContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  updateLocationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accent,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: 6,
    borderRadius: Roundness.sm,
  },
  updateLocationBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  metadataCard: {
    backgroundColor: colors.surface,
    borderRadius: Roundness.lg,
    borderWidth: 1.2,
    borderColor: colors.border,
    paddingHorizontal: Spacing.md,
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: 1.2,
    borderBottomColor: colors.border,
  },
  metaLabelCol: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaIcon: {
    marginRight: Spacing.sm,
  },
  metaLabel: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: '600',
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    flex: 1,
    textAlign: 'right',
    marginLeft: Spacing.md,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  errorText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
  },
  backLink: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: colors.surface,
    borderRadius: Roundness.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  backLinkText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accentDark,
  },
  telemetryGrid: {
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: Roundness.lg,
    paddingHorizontal: Spacing.md,
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  telemetryRow: {
    flexDirection: 'row',
    borderBottomWidth: 1.2,
    borderBottomColor: colors.border,
    paddingVertical: Spacing.md,
  },
  telemetryCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  telemetryCellContent: {
    flex: 1,
  },
  telemetryValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  telemetryLabel: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '600',
    marginTop: 1,
  },
  colorSection: {
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: Roundness.lg,
    padding: Spacing.md,
    marginBottom: Spacing.xl,
  },
  colorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  activeColorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Roundness.round,
    borderWidth: 1,
  },
  activeColorText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.text,
    marginLeft: 4,
  },
  colorButtonsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  colorButton: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
    borderRadius: Roundness.md,
    borderWidth: 1.2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceDark,
  },
  colorButtonActiveWarm: {
    borderColor: '#FFA500',
    backgroundColor: 'rgba(255, 165, 0, 0.05)',
  },
  colorButtonActiveWhite: {
    borderColor: colors.accent,
    backgroundColor: `${colors.accent}10`,
  },
  colorButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginTop: Spacing.xs,
  },
  colorSubText: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '600',
    marginTop: 2,
  },
  telemetrySectionSubTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },
  telemetryListCard: {
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: Roundness.lg,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
  },
  telemetryListRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: 1.2,
    borderBottomColor: colors.border,
  },
  telemetryListLabel: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: '600',
  },
  telemetryListValue: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  telemetryListUnit: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
  },
  extraInfoContainer: {
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  extraInfoRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  extraInfoCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: Roundness.lg,
    padding: Spacing.md,
  },
  extraInfoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    gap: 6,
  },
  extraInfoLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
  },
  extraInfoValue: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
  },
  extraInfoUnit: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '600',
  }
});

export default StreetlightDetailScreen;
