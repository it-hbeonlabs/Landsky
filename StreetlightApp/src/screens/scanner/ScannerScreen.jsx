import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
  Animated,
  Easing,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import CustomAlert from '../../components/CustomAlert';

const { width } = Dimensions.get('window');

const FRAME_SIZE = width * 0.64;

export default function ScannerScreen({ onScanSuccess }) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute();
  const { mode = 'streetlight' } = route.params || {};
  const { colors } = useTheme();

  const [permission, requestPermission] = useCameraPermissions();

  const [scanned, setScanned] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [laserAnim] = useState(() => new Animated.Value(0));
  const [scanAlertVisible, setScanAlertVisible] = useState(false);
  const [scannedData, setScannedData] = useState('');

  const styles = getStyles(colors);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(laserAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const handleBarcodeScanned = ({ data }) => {
    if (scanned || !data) return;

    setScanned(true);
    setScannedData(data);
    setScanAlertVisible(true);
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
    });

    if (!result.canceled) {
      Alert.alert(t('imageSelected'));
    }
  };

  if (!permission) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <Ionicons
          name="camera-outline"
          size={80}
          color={colors.accent}
        />

        <Text style={styles.permissionTitle}>
          {t('cameraAccessRequired')}
        </Text>

        <Pressable
          style={styles.permissionButton}
          onPress={requestPermission}
        >
          <Text style={styles.permissionButtonText}>
            {t('grantPermission')}
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const laserTranslate = laserAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [20, FRAME_SIZE - 20],
  });

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torchOn}
        barcodeScannerSettings={{
          barcodeTypes: [
            'qr',
            'ean13',
            'code128',
            'code39',
            'pdf417',
          ],
        }}
        onBarcodeScanned={handleBarcodeScanned}
      />

      {/* TOP */}
      <View style={styles.topOverlay}>
        <SafeAreaView>
          <View style={styles.header}>
            <Pressable
              onPress={() => {
                if (onScanSuccess) {
                  onScanSuccess();
                } else {
                  navigation.goBack();
                }
              }}
            >
              <Ionicons
                name="chevron-back"
                size={34}
                color={colors.accent}
              />
            </Pressable>

            <Text style={styles.headerTitle}>
              {t('qrCodeScanner')}
            </Text>

            <View style={{ width: 34 }} />
          </View>
        </SafeAreaView>
      </View>

      {/* CENTER */}
      <View style={styles.centerRow}>
        <View style={styles.sideOverlay} />

        <View style={styles.scanFrame}>
          <View style={[styles.corner, styles.tl]} />
          <View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} />
          <View style={[styles.corner, styles.br]} />

          <Animated.View
            style={[
              styles.laser,
              {
                transform: [
                  {
                    translateY: laserTranslate,
                  },
                ],
              },
            ]}
          />
        </View>

        <View style={styles.sideOverlay} />
      </View>

      {/* BOTTOM */}
      <View style={styles.bottomOverlay}>
        <Text style={styles.helperText}>
          {t('alignQrCodeToScan')}
        </Text>

        <View style={styles.actionRow}>
          <Pressable
            style={styles.actionButton}
            onPress={pickImage}
          >
            <Ionicons
              name="image-outline"
              size={34}
              color="#FFFFFF"
            />

            <Text style={styles.actionText}>
              {t('openAlbum')}
            </Text>
          </Pressable>

          <Pressable
            style={styles.actionButton}
            onPress={() => setTorchOn(!torchOn)}
          >
            <Ionicons
              name={
                torchOn
                  ? 'flashlight'
                  : 'flashlight-outline'
              }
              size={34}
              color="#FFFFFF"
            />

            <Text style={styles.actionText}>
              {torchOn
                ? t('tapTurnLightOff')
                : t('tapTurnLightOn')}
            </Text>
          </Pressable>
        </View>
      </View>

      <CustomAlert
        visible={scanAlertVisible}
        title={t('qrScannedSuccess') || 'QR Code Scanned Successfully'}
        message={`${t('serialNumberLabel') || 'Serial Number:'} ${scannedData}`}
        buttons={[
          {
            text: t('rescan') || 'Rescan',
            style: 'cancel',
            onPress: () => {
              setScanAlertVisible(false);
              setScanned(false);
            },
          },
          {
            text: mode === 'gateway' ? (t('Add Gateway') || 'Add Gateway') : (t('Add Streetlight') || 'Add Streetlight'),
            onPress: () => {
              setScanAlertVisible(false);
              setScanned(false);

              if (onScanSuccess) {
                onScanSuccess();
              }

              navigation.replace(mode === 'gateway' ? 'AddGateway' : 'AddStreetlight', {
                serialNumber: scannedData,
              });
            },
          },
        ]}
        onRequestClose={() => {
          setScanAlertVisible(false);
          setScanned(false);
        }}
      />
    </View>
  );
}

const CORNER = 30;

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },

  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },

  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },

  permissionTitle: {
    color: '#FFF',
    fontSize: 18,
    marginTop: 20,
  },

  permissionButton: {
    marginTop: 20,
    backgroundColor: colors.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },

  permissionButtonText: {
    fontWeight: '700',
    color: '#FFFFFF',
  },

  topOverlay: {
    flex: 1.4,
    backgroundColor: 'rgba(0,0,0,0.42)',
  },

  centerRow: {
    flexDirection: 'row',
    height: FRAME_SIZE,
  },

  sideOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.42)',
  },

  bottomOverlay: {
    flex: 2,
    backgroundColor: 'rgba(0,0,0,0.42)',
    alignItems: 'center',
  },

  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },

  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '500',
  },

  scanFrame: {
    width: FRAME_SIZE,
    height: FRAME_SIZE,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },

  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderColor: colors.accent,
  },

  tl: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
  },

  tr: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
  },

  bl: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
  },

  br: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
  },

  laser: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: 2,
    backgroundColor: colors.accent,
    shadowColor: colors.accent,
    shadowOpacity: 1,
    shadowRadius: 8,
  },

  helperText: {
    color: '#FFF',
    fontSize: 16,
    marginTop: 34,
    marginBottom: 60,
    fontWeight: '400',
  },

  actionRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-evenly',
  },

  actionButton: {
    alignItems: 'center',
    width: 130,
  },

  actionText: {
    marginTop: 12,
    textAlign: 'center',
    color: '#FFF',
    fontSize: 13,
    lineHeight: 18,
  },
});
