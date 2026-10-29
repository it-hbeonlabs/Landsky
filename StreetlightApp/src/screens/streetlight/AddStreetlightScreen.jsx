import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  FlatList,
} from 'react-native';
import * as Location from 'expo-location';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import CustomButton from '../../components/CustomButton';
import CustomInput from '../../components/CustomInput';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';
import { Roundness } from '../../constants/layout';
import { useApp } from '../../context/AppContext';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import CustomAlert from '../../components/CustomAlert';

// Helper to parse EUI and Name from QR Code format
const parseQrCode = (data) => {
  if (!data) return { eui: '', name: '' };
  
  try {
    const parsed = JSON.parse(data);
    if (parsed && typeof parsed === 'object') {
      const eui = parsed.eui || parsed.serialNumber || parsed.number || parsed.id || data;
      const name = parsed.name || parsed.gatewayName || parsed.title || '';
      return { eui: String(eui), name: String(name) };
    }
  } catch (_e) {}

  let processedData = data.trim();

  // Remove surrounding curly braces if any
  if (processedData.startsWith('{') && processedData.endsWith('}')) {
    processedData = processedData.slice(1, -1).trim();
  }

  // Handle Key-Value pairs separated by comma, semicolon, ampersand, or newline
  const isKeyValue = processedData.includes(':') || (processedData.includes('=') && (processedData.includes('&') || processedData.toLowerCase().includes('eui=')));
  
  if (isKeyValue) {
    const params = {};
    const parts = processedData.split(/[,;&\n]/).map(p => p.trim()).filter(Boolean);
    
    parts.forEach(p => {
      let key = '';
      let value = '';
      
      const colonIndex = p.indexOf(':');
      const eqIndex = p.indexOf('=');
      
      if (colonIndex !== -1 && (eqIndex === -1 || colonIndex < eqIndex)) {
        key = p.substring(0, colonIndex).trim().toLowerCase();
        value = p.substring(colonIndex + 1).trim();
      } else if (eqIndex !== -1) {
        key = p.substring(0, eqIndex).trim().toLowerCase();
        value = p.substring(eqIndex + 1).trim();
      }
      
      if (key) {
        // Remove quotes if present
        if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
        if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
        params[decodeURIComponent(key)] = decodeURIComponent(value);
      }
    });

    const eui = params.serialnumber || params.deveui || params.eui || params.id || '';
    const name = params.name || params.gatewayname || params.title || params.streetlightname || '';
    
    if (eui || name) {
      return { eui: eui || processedData, name };
    }
  }

  // Handle delimited data without keys (e.g. Name;EUI;...) or (Name,EUI,...)
  if (processedData.includes(';') || processedData.includes(',')) {
    const delimiter = processedData.includes(';') ? ';' : ',';
    const parts = processedData.split(delimiter).map(p => p.trim()).filter(Boolean);
    
    if (parts.length >= 2) {
      let part0 = parts[0];
      let part1 = parts[1];
      let eui = part0;
      let name = part1;

      // Check if part1 looks more like an EUI (hex characters)
      const isHex = (str) => /^[0-9A-Fa-f]+$/.test(str);
      
      if (isHex(part1) && !isHex(part0)) {
        eui = part1;
        name = part0;
      }
      
      return { eui, name };
    }
  }

  return { eui: processedData, name: '' };
};

export const AddStreetlightScreen = () => {
  const { scanQrAndUpdateLocation, streetlights, updateStreetlightLocation } = useApp();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute();
  const { colors } = useTheme();

  const styles = getStyles(colors);

  // Scanned parameter from scanner
  const { serialNumber } = route.params || {};

  // Parse scanned QR Code EUI and Name
  const parsed = parseQrCode(serialNumber);

  // Form States
  const [eui, setEui] = useState(parsed.eui || serialNumber || '');
  const [lightName, setLightName] = useState(parsed.name || '');
  const [isNameFromQr, setIsNameFromQr] = useState(!!parsed.name);
  const [tenantId, setTenantId] = useState('1');
  const [poleNumber, setPoleNumber] = useState('');
  const [gatewayName, setGatewayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successAlertVisible, setSuccessAlertVisible] = useState(false);
  const [errorAlertVisible, setErrorAlertVisible] = useState(false);
  const [updateModeActive, setUpdateModeActive] = useState(false);
  const [successMessage, setSuccessMessage] = useState(t('Streetlight register successfully!'));

  // Modal Picker States
  const [pickerModalVisible, setPickerModalVisible] = useState(false);
  const [gatewayPickerModalVisible, setGatewayPickerModalVisible] = useState(false);

  const gateways = (streetlights || []).filter(l => l.isGateway);
  const gatewayNames = gateways.map(g => g.name);

  // GPS States (kept in background, not displayed on UI)
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);

  // Track previous serialNumber to update form states during render when navigated with scanner params
  const [prevSerialNumber, setPrevSerialNumber] = useState(serialNumber);
  if (serialNumber !== prevSerialNumber) {
    setPrevSerialNumber(serialNumber);
    const updated = parseQrCode(serialNumber);
    setEui(updated.eui || serialNumber || '');
    setLightName(updated.name || '');
    setIsNameFromQr(!!updated.name);
  }

  // Prefill existing data
  useEffect(() => {
    if (eui && streetlights) {
      const existing = streetlights.find(s => !s.isGateway && s.eui === eui);
      if (existing) {
        setUpdateModeActive(true);
        const gw = streetlights.find(g => g.isGateway && g.dbId === existing.gatewayId);
        const exGatewayName = gw ? gw.name : '';
        const exPole = existing.poleNumber || '';
        
        setPoleNumber(prev => prev || exPole);
        setGatewayName(prev => prev || exGatewayName);
        setLightName(prev => prev || existing.name || '');
      } else {
        setUpdateModeActive(false);
      }
    }
  }, [eui, streetlights]);

  // Get location on mount and background fetch
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          return;
        }

        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (isMounted && loc && loc.coords) {
          setLatitude(loc.coords.latitude);
          setLongitude(loc.coords.longitude);
        }
      } catch (error) {
        console.log('Error getting GPS coordinate data:', error);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleRegister = async () => {
    if (!lightName.trim()) {
      Alert.alert(t('validationError'), t('pleaseEnterStreetlightName'));
      return;
    }
    if (!poleNumber.trim()) {
      Alert.alert(t('validationError'), t('pleaseEnterPoleNumber'));
      return;
    }

    setSubmitting(true);
    
    try {
      const targetEui = eui || `ST-${Math.floor(100000 + Math.random() * 900000)}`;
      const selectedGateway = gateways.find(g => g.name === gatewayName);

      const existingLight = streetlights.find(s => !s.isGateway && s.eui === targetEui);

      if (existingLight) {
        const gw = gateways.find(g => g.dbId === existingLight.gatewayId);
        const existingGatewayName = gw ? gw.name : '';
        const existingPole = existingLight.poleNumber || '';

        const hasChanged = poleNumber !== existingPole || gatewayName !== existingGatewayName;

        if (hasChanged) {
          const formattedQrCode = `serialnumber:${targetEui},name:${lightName}`;
          const success = await scanQrAndUpdateLocation({
            qr_code: formattedQrCode,
            latitude: latitude || 23.2599,
            longitude: longitude || 77.4126,
            pole_number: poleNumber,
            name: lightName,
            gateway_id: selectedGateway ? selectedGateway.dbId : undefined,
            light_id: existingLight.dbId,
          });

          if (success) {
            setSuccessMessage(t('Streetlight updated successfully!'));
            setSuccessAlertVisible(true);
          } else {
            Alert.alert(t('Error') || 'Error', t('Failed to update streetlight') || 'Failed to update streetlight');
          }
        } else {
          await updateStreetlightLocation(
            existingLight.id,
            latitude || 23.2599,
            longitude || 77.4126
          );
          setErrorAlertVisible(true);
        }
        setSubmitting(false);
        return;
      }

      const formattedQrCode = `serialnumber:${targetEui},name:${lightName}`;
      const success = await scanQrAndUpdateLocation({
        qr_code: formattedQrCode,
        latitude: latitude || 23.2599,
        longitude: longitude || 77.4126,
        pole_number: poleNumber,
        name: lightName,
        gateway_id: selectedGateway ? selectedGateway.dbId : undefined,
      });

      if (success) {
        setSuccessMessage(t('Streetlight register successfully!'));
        setSuccessAlertVisible(true);
      } else {
        Alert.alert(t('Error') || 'Error', t('Failed to add streetlight') || 'Failed to add streetlight');
      }
    } catch (error) {
      console.log('Error processing streetlight:', error);
      Alert.alert(t('Error') || 'Error', t('Something went wrong') || 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('MainTabs');
    }
  };



  return (
    <SafeAreaView style={styles.container}>
      {/* Header Bar */}
      <View style={styles.header}>
        <Pressable onPress={handleBack} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('addLight')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          
          <Text style={styles.sectionTitle}>{t('assetHardwareInfo')}</Text>

          {/* 1. EUI (Scanned Serial Number) */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>{t('euiLabel')}</Text>
            <View style={styles.readonlyBox}>
              <Ionicons name="barcode" size={18} color={colors.textDark} style={{ marginRight: 8 }} />
              <Text style={styles.readonlyText}>{eui || t('noCodeScanned')}</Text>
            </View>
          </View>

          {/* 2. Streetlight Name */}
          {(isNameFromQr || updateModeActive) ? (
            <View style={styles.formGroup}>
              <Text style={styles.label}>{t('streetlightNameLabel')}</Text>
              <View style={styles.readonlyBox}>
                <Ionicons name="bulb-outline" size={18} color={colors.textDark} style={{ marginRight: 8 }} />
                <Text style={styles.readonlyText}>{lightName}</Text>
              </View>
            </View>
          ) : (
            <CustomInput
              label={t('streetlightNameLabel')}
              value={lightName}
              onChangeText={setLightName}
              placeholder={t('streetlightNamePlaceholder')}
              iconName="bulb-outline"
            />
          )}

          {/* 3. Tenant ID Dropdown */}
          {/*
          <Pressable style={styles.formGroup} onPress={() => setPickerModalVisible(true)}>
            <Text style={styles.label}>{t('tenantIdLabel')}</Text>
            <View style={styles.pickerTrigger}>
              <Ionicons name="key-outline" size={18} color={colors.textMuted} style={{ marginRight: 8 }} />
              <Text style={styles.pickerTriggerText}>
                {tenantId}
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.textDark} style={styles.pickerChevron} />
            </View>
          </Pressable>
          */}

          {/* 4. Pole Number (below Tenant ID) */}
          <CustomInput
            label={t('poleNumberLabel')}
            value={poleNumber}
            onChangeText={setPoleNumber}
            placeholder={t('poleNumberPlaceholder')}
            iconName="flag-outline"
          />

          {/* 5. Gateway Name Dropdown */}
          <Pressable style={styles.formGroup} onPress={() => setGatewayPickerModalVisible(true)}>
            <Text style={styles.label}>{t('gatewayNameLabel') || 'Gateway Name'}</Text>
            <View style={styles.pickerTrigger}>
              <Ionicons name="business-outline" size={18} color={colors.textMuted} style={{ marginRight: 8 }} />
              <Text style={styles.pickerTriggerText}>
                {gatewayName || t('selectGateway')}
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.textDark} style={styles.pickerChevron} />
            </View>
          </Pressable>

          {/* Submit Action */}
          <CustomButton
            title={t('addLight')}
            onPress={handleRegister}
            loading={submitting}
            style={styles.submitBtn}
          />

        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal Picker for Tenant ID */}
      {/*
      <Modal
        visible={pickerModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPickerModalVisible(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setPickerModalVisible(false)}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeaderTitle}>
                {t('selectTenantIdTitle')}
              </Text>
              <Pressable onPress={() => setPickerModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>

            <FlatList
              data={['1', '2', '3', '4', '5']}
              keyExtractor={(item) => item}
              showsVerticalScrollIndicator={true}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.modalItem}
                  onPress={() => {
                    setTenantId(item);
                    setPickerModalVisible(false);
                  }}
                >
                  <Text style={styles.modalItemText}>{t('tenantText')} {item}</Text>
                  {item === tenantId ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                  ) : null}
                </Pressable>
              )}
              contentContainerStyle={{ paddingBottom: 40 }}
            />
          </View>
        </Pressable>
      </Modal>
      */}

      {/* Modal Picker for Gateway Name */}
      <Modal
        visible={gatewayPickerModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setGatewayPickerModalVisible(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setGatewayPickerModalVisible(false)}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeaderTitle}>
                {t('selectGateway') || 'Select Gateway'}
              </Text>
              <Pressable onPress={() => setGatewayPickerModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>

            <FlatList
              data={gatewayNames}
              keyExtractor={(item, index) => item + index}
              showsVerticalScrollIndicator={true}
              ListEmptyComponent={() => (
                <Text style={{ textAlign: 'center', margin: 20, color: colors.textMuted }}>No Gateways Found</Text>
              )}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.modalItem}
                  onPress={() => {
                    setGatewayName(item);
                    setGatewayPickerModalVisible(false);
                  }}
                >
                  <Text style={styles.modalItemText}>{item}</Text>
                  {item === gatewayName ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                  ) : null}
                </Pressable>
              )}
              contentContainerStyle={{ paddingBottom: 40 }}
            />
          </View>
        </Pressable>
      </Modal>
      {/* Success Alert */}
      <CustomAlert
        visible={successAlertVisible}
        title={t('Success')}
        message={successMessage}
        buttons={[
          {
            text: t('ok') || 'OK',
            onPress: () => {
              setSuccessAlertVisible(false);
              handleBack();
            },
          },
        ]}
        onRequestClose={() => {
          setSuccessAlertVisible(false);
          handleBack();
        }}
      />

      {/* Error / Streetlight Exists Alert */}
      <CustomAlert
        visible={errorAlertVisible}
        title={t('Error')}
        message={t('This Streetlight already exists.')}
        buttons={[
          {
            text: t('ok') || 'OK',
            onPress: () => setErrorAlertVisible(false),
          },
        ]}
        onRequestClose={() => setErrorAlertVisible(false)}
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
    borderBottomWidth: 0,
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
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xl * 2,
  },
  sectionTitle: {
    ...Typography.caption,
    color: colors.textMuted,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
  },
  formGroup: {
    marginBottom: Spacing.md,
  },
  label: {
    ...Typography.bodyBold,
    color: colors.text,
    fontSize: 14,
    marginBottom: 6,
  },
  readonlyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceDark,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: Roundness.md,
    height: 48,
    paddingHorizontal: Spacing.md,
  },
  readonlyText: {
    fontSize: 14,
    color: colors.textMuted,
    fontWeight: '600',
  },
  pickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1.2,
    borderRadius: Roundness.md,
    height: 48,
    paddingHorizontal: Spacing.md,
    position: 'relative',
  },
  pickerTriggerText: {
    fontSize: 14,
    color: colors.text,
    fontWeight: '500',
  },
  pickerChevron: {
    position: 'absolute',
    right: Spacing.md,
  },
  submitBtn: {
    marginTop: Spacing.lg,
    backgroundColor: colors.accentDark,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '45%',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalHeaderTitle: {
    ...Typography.h3,
    color: colors.text,
    fontWeight: '700',
  },
  modalItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalItemText: {
    fontSize: 14,
    color: colors.text,
    fontWeight: '500',
  },
});

export default AddStreetlightScreen;
