import React, { useMemo, useRef } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { useTranslation } from '../../context/LanguageContext';
import { Spacing } from '../../constants/spacing';
import { Roundness, Shadows } from '../../constants/layout';

const MapScreen = ({ route, navigation }) => {
  const { colors, isDark } = useTheme();
  const { streetlights } = useApp();
  const { t } = useTranslation();
  const webViewRef = useRef(null);
  
  // Optional wardId if navigated from Wards directory, or focusLocation from AllottedZoneCard
  const wardId = route?.params?.wardId || null;
  const focusLocation = route?.params?.focusLocation || null;

  // Filter streetlights by ward if wardId is provided
  const mapLights = useMemo(() => {
    let list = streetlights || [];
    if (wardId && wardId !== 'All Wards') {
      list = list.filter(l => l.ward === wardId);
    }
    // Only include lights with valid coordinates and exclude gateways
    return list.filter(l => l.latitude && l.longitude && !l.isGateway);
  }, [streetlights, wardId]);

  const onlineCount = mapLights.filter(l => {
    const isOnline = l.connectionStatus ? (l.connectionStatus.toLowerCase() === 'on' || l.connectionStatus.toLowerCase() === 'online') : (l.is_active || l.status === 'Active' || l.status === 'Online');
    return isOnline;
  }).length;
  const totalLights = mapLights.length;
  const offlineCount = totalLights - onlineCount;
  const gatewaysCount = wardId ? new Set(mapLights.filter(l => l.gateway_id).map(l => l.gateway_id)).size : 0;

  const mapBackground = isDark ? '#0d1117' : '#F5F6F8';
  const mapApiKey = process.env.EXPO_PUBLIC_MAP_API_KEY || 'cb1_2lwq_1_02284cb8882fd6148f92cc12';
  const tileLayerUrl = isDark 
    ? `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${mapApiKey}`
    : `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${mapApiKey}`;

  // Generate HTML for Leaflet (memoized so WebView doesn't reload on every render)
  const mapHtml = useMemo(() => `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/5.15.4/css/all.min.css" />
      <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
      <style>
        body { padding: 0; margin: 0; background-color: ${mapBackground}; }
        html, body, #map { height: 100%; width: 100%; }
        /* Custom map styling to match screenshots */
        .leaflet-container { background-color: ${mapBackground}; }
        /* Shift zoom control up to avoid phone navigation overlap */
        .leaflet-bottom { bottom: 40px !important; }
      </style>
    </head>
    <body>
      <div id="map"></div>
      <script>
        const map = L.map('map', { 
          zoomControl: false,
          minZoom: 3,
          maxZoom: 24,
          maxBounds: [
            [-90, -180],
            [90, 180]
          ],
          maxBoundsViscosity: 1.0
        }).setView([20.5937, 78.9629], 4);
        
        // Add zoom control manually to bottom-left to avoid header overlay
        L.control.zoom({ position: 'bottomleft' }).addTo(map);

        // CARTO TileLayer (Dark or Light)
        L.tileLayer('${tileLayerUrl}', {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
          subdomains: 'abcd',
          maxNativeZoom: 20,
          maxZoom: 24,
          noWrap: true
        }).addTo(map);

        window.markers = [];
        window.focusMarker = null;

        function escapeHtml(str) {
          return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
        }

        window.focusOnLocation = function(lat, lng, zoom, label) {
          if (typeof lat !== 'number' || typeof lng !== 'number') return;
          if (window.focusMarker) {
            map.removeLayer(window.focusMarker);
            window.focusMarker = null;
          }
          const iconHtml = '<div style="color: #0284C7; font-size: 28px; text-align: center; text-shadow: 0 2px 6px rgba(0,0,0,0.35);"><i class="fas fa-map-marker-alt"></i></div>';
          const zoneIcon = L.divIcon({
            html: iconHtml,
            className: 'custom-zone-marker-icon',
            iconSize: [28, 28],
            iconAnchor: [14, 28],
            popupAnchor: [0, -28]
          });
          window.focusMarker = L.marker([lat, lng], { icon: zoneIcon }).addTo(map);
          if (label) {
            window.focusMarker.bindPopup('<b>' + escapeHtml(label) + '</b>').openPopup();
          }
          map.setView([lat, lng], zoom || 14);
        };

        window.updateMapData = function(lightDataStr, firstLoad, skipFitBounds) {
          const lightData = JSON.parse(lightDataStr);
          const bounds = L.latLngBounds();
          let hasMarkers = false;

          // Clear existing markers
          window.markers.forEach(m => map.removeLayer(m));
          window.markers = [];

          lightData.forEach(light => {
            const isOnline = light.connectionStatus ? (light.connectionStatus.toLowerCase() === 'on' || light.connectionStatus.toLowerCase() === 'online') : (light.is_active || light.status === 'Active' || light.status === 'Online');
            const color = isOnline ? '#12670cff' : '#991010ff';
            
            const iconHtml = \`<div style="color: \${color}; font-size: 24px; text-align: center; text-shadow: 0 0 5px rgba(0,0,0,0.3);"><i class="fas fa-map-marker-alt"></i></div>\`;
            
            const customIcon = L.divIcon({
              html: iconHtml,
              className: 'custom-marker-icon',
              iconSize: [24, 24],
              iconAnchor: [12, 24],
              popupAnchor: [0, -24]
            });

            const marker = L.marker([light.latitude, light.longitude], {
              icon: customIcon
            }).addTo(map);
            
            // Add popup with HTML escaping
            marker.bindPopup('<b>' + escapeHtml(light.name || light.id) + '</b><br>Status: ' + (isOnline ? 'Online' : 'Offline'));
            
            window.markers.push(marker);
            bounds.extend([light.latitude, light.longitude]);
            hasMarkers = true;
          });

          // Fit map to markers only on first load unless a specific focusLocation was requested
          if (!skipFitBounds && firstLoad && hasMarkers) {
            map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
          }
        };
      </script>
    </body>
    </html>
  `, [mapBackground, tileLayerUrl]);

  const isFirstLoad = useRef(true);

  const syncMapState = React.useCallback(() => {
    if (webViewRef.current) {
      const safeData = JSON.stringify(JSON.stringify(mapLights));
      const skipFit = Boolean(focusLocation);
      const focusCall = focusLocation
        ? `if (window.focusOnLocation) { window.focusOnLocation(${Number(focusLocation.latitude)}, ${Number(focusLocation.longitude)}, ${Number(focusLocation.zoom || 14)}, ${JSON.stringify(String(focusLocation.label || ''))}); }`
        : '';
      const script = `
        try {
          if (window.updateMapData) {
            window.updateMapData(${safeData}, ${isFirstLoad.current}, ${skipFit});
          }
          ${focusCall}
        } catch(e) {}
        true;
      `;
      webViewRef.current.injectJavaScript(script);
      isFirstLoad.current = false;
    }
  }, [mapLights, focusLocation]);

  React.useEffect(() => {
    syncMapState();
  }, [syncMapState]);

  const transparentSurface = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.3)';
  const transparentIconBg = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.primary }]} edges={['top', 'left', 'right']}>
      {/* WebView Map (Full Background) */}
      <View style={styles.mapContainer}>
        <WebView
          ref={webViewRef}
          source={{ html: mapHtml, baseUrl: '' }}
          originWhitelist={['*']}
          style={[styles.webview, { backgroundColor: mapBackground }]}
          scrollEnabled={false}
          bounces={false}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          onLoadEnd={syncMapState}
        />
      </View>
      
      {/* Floating Header Overlay */}
      <View style={styles.headerOverlay} pointerEvents="box-none">
        <View style={styles.topHeaderRow}>
          {/* Back Button (Commented out per user request) */}
          {/* <Pressable style={[styles.iconButton, { backgroundColor: isDark ? 'rgba(30,30,30,0.85)' : 'rgba(255,255,255,0.9)' }]} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable> */}

          {/* Dashboard/KPI Card */}
          <View style={[styles.kpiCard, { backgroundColor: isDark ? 'rgba(25,25,25,0.65)' : 'rgba(201, 201, 201, 0.7)', borderWidth: 0 }]}>
            <View style={styles.kpiHeaderRow}>
              <View style={styles.titleSection}>
                <View style={[styles.iconBadge, { backgroundColor: transparentIconBg }]}>
                  <Ionicons name="location-outline" size={20} color={colors.accent} />
                </View>
                <View>
                  <Text style={[styles.kpiTitle, { color: colors.text }]}>
                    {focusLocation?.label ? focusLocation.label : wardId ? wardId : t('cityMap', { defaultValue: 'City Map' })}
                  </Text>
                  <Text style={[styles.kpiSubtitle, { color: colors.textMuted }]}>
                    {t('liveDeviceStatus', { defaultValue: 'Live device positions & status' })} • {t('updated', { defaultValue: 'Updated' })} {new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'})}
                  </Text>
                </View>
              </View>
              
              {wardId ? (
                // Ward view stats
                <View style={styles.wardStatsGrid}>
                  <View style={[styles.wardStatBox, { backgroundColor: transparentSurface }]}>
                    <Ionicons name="bulb-outline" size={14} color={colors.info} />
                    <View style={styles.wardStatTextCol}>
                      <Text style={[styles.wardStatLabel, { color: colors.textMuted }]}>{t('totalLights', { defaultValue: 'Total Lights' })}</Text>
                      <Text style={[styles.wardStatValue, { color: colors.info }]}>{totalLights}</Text>
                    </View>
                  </View>
                  <View style={[styles.wardStatBox, { backgroundColor: transparentSurface }]}>
                    <Ionicons name="wifi" size={14} color={colors.success} />
                    <View style={styles.wardStatTextCol}>
                      <Text style={[styles.wardStatLabel, { color: colors.textMuted }]}>{t('online', { defaultValue: 'Online' })}</Text>
                      <Text style={[styles.wardStatValue, { color: colors.success }]}>{onlineCount}</Text>
                    </View>
                  </View>
                  <View style={[styles.wardStatBox, { backgroundColor: transparentSurface }]}>
                    <Ionicons name="wifi-outline" size={14} color={colors.danger} />
                    <View style={styles.wardStatTextCol}>
                      <Text style={[styles.wardStatLabel, { color: colors.textMuted }]}>{t('offline', { defaultValue: 'Offline' })}</Text>
                      <Text style={[styles.wardStatValue, { color: colors.danger }]}>{offlineCount}</Text>
                    </View>
                  </View>
                  <View style={[styles.wardStatBox, { backgroundColor: transparentSurface }]}>
                    <Ionicons name="flash-outline" size={14} color="#F59E0B" />
                    <View style={styles.wardStatTextCol}>
                      <Text style={[styles.wardStatLabel, { color: colors.textMuted }]}>{t('gateways', { defaultValue: 'Gateways' })}</Text>
                      <Text style={[styles.wardStatValue, { color: "#F59E0B" }]}>{gatewaysCount}</Text>
                    </View>
                  </View>
                </View>
              ) : (
                // City Map stats
                <View style={styles.statsRow}>
                  {/* Online */}
                  <View style={[styles.statPill, { borderColor: '#12670cff', backgroundColor: isDark ? 'rgba(0,230,118,0.05)' : 'rgba(0,230,118,0.1)' }]}>
                    <Ionicons name="wifi" size={14} color="#12670cff" />
                    <Text style={[styles.statText, { color: '#12670cff' }]}>{onlineCount} {t('online', { defaultValue: 'Online' })}</Text>
                  </View>
                  {/* Offline */}
                  <View style={[styles.statPill, { borderColor: '#991010ff', backgroundColor: isDark ? 'rgba(255,23,68,0.05)' : 'rgba(255,23,68,0.1)' }]}>
                    <Ionicons name="wifi-outline" size={14} color="#991010ff" />
                    <Text style={[styles.statText, { color: '#991010ff' }]}>{offlineCount} {t('offline', { defaultValue: 'Offline' })}</Text>
                  </View>
                  {/* Total */}
                  <View style={[styles.statPill, { borderColor: colors.textMuted, backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)' }]}>
                    <Ionicons name="navigate-outline" size={14} color={colors.textMuted} />
                    <Text style={[styles.statText, { color: colors.textMuted }]}>{totalLights} {t('total', { defaultValue: 'Total' })}</Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  mapContainer: {
    flex: 1,
  },
  webview: {
    flex: 1,
    backgroundColor: '#0d1117',
  },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    padding: Spacing.md,
    zIndex: 10,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  iconButton: {
    padding: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(150,150,150,0.2)',
    ...Shadows.sm,
  },
  kpiCard: {
    flex: 1,
    borderRadius: Roundness.lg,
    // borderWidth: 1, // Reduced border width
    marginTop: Spacing.lg, // Added top margin
    padding: Spacing.md,
    // ...Shadows.md,
  },
  kpiHeaderRow: {
    flexDirection: 'column', // Changed to column to center the stats row nicely under the title
    gap: Spacing.md,
  },
  titleSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: Spacing.sm,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 2,
  },
  kpiSubtitle: {
    fontSize: 11,
    fontWeight: '500',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center', // Centers the Online, Offline, Total pills
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  statText: {
    fontSize: 12,
    fontWeight: '600',
  },
  wardStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  wardStatBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Roundness.md,
    gap: Spacing.xs,
    minWidth: '45%',
  },
  wardStatTextCol: {
    flexDirection: 'column',
  },
  wardStatLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  wardStatValue: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: -2,
  },
});

export default MapScreen;
