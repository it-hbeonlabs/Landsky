import React, { useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Animated,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, FontAwesome } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { Spacing } from '../../constants/spacing';
import { Roundness } from '../../constants/layout';
import { useTranslation } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import CustomTimePicker from '../../components/CustomTimePicker';
import Slider from '@react-native-community/slider';
import { apiCreateSchedule, apiUpdateSchedule, apiDeleteSchedule, apiFetchSchedules } from '../../services/api';

const AnimatedToggle = ({ isActive, onToggle, activeColor, inactiveColor }) => {
  const scaleAnim = React.useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 0.8, duration: 100, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();
    onToggle();
  };

  return (
    <Pressable onPress={handlePress} style={{ padding: 4 }}>
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <FontAwesome 
          name={isActive ? "toggle-on" : "toggle-off"} 
          size={32} 
          color={isActive ? activeColor : inactiveColor} 
        />
      </Animated.View>
    </Pressable>
  );
};

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const ScheduleScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { streetlights, schedules, setSchedules } = useApp();

  const isGlobalMode = !route.params?.id;
  const targetLightId = isGlobalMode ? null : route.params.id;
  
  // State
  const [onTime, setOnTime] = useState('18:00');
  const [offTime, setOffTime] = useState('06:00');
  const [showOnTimePicker, setShowOnTimePicker] = useState(false);
  const [showOffTimePicker, setShowOffTimePicker] = useState(false);
  const [repeat, setRepeat] = useState('Custom'); // 'Daily', 'Weekly', 'Custom'
  const [selectedDays, setSelectedDays] = useState([1, 2, 3, 4, 5]); // Default Mon-Fri
  const [brightness, setBrightness] = useState(100);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [displaySchedules, setDisplaySchedules] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // For global mode, find all non-gateway lights
  const nonGatewayLights = React.useMemo(() => {
    return streetlights.filter(s => !s.isGateway);
  }, [streetlights]);

  // Resolve the single light ID (DB ID) for individual mode
  const singleLightDbId = React.useMemo(() => {
    if (targetLightId) {
      const light = streetlights.find(s => s.id === targetLightId);
      return light?.dbId || targetLightId;
    }
    return null;
  }, [targetLightId, streetlights]);

  React.useEffect(() => {
    fetchSchedules();
  }, [singleLightDbId, schedules]);

  const fetchSchedules = async () => {
    setIsLoading(true);
    try {
      // Fetch fresh schedules from the backend
      const backendSchedules = await apiFetchSchedules(singleLightDbId || undefined);
      if (Array.isArray(backendSchedules)) {
        const mapped = backendSchedules.map(s => ({
          id: String(s.id),
          dbId: s.id,
          onTime: s.start_time,
          offTime: s.stop_time,
          repeat: s.is_periodic === 'daily' ? 'Daily' : (s.is_periodic === 'custom' ? 'Custom' : 'Weekly'),
          isActive: !!s.is_active,
          brightness: s.brightness || 100,
          daysOfWeek: s.days_of_week ? (typeof s.days_of_week === 'string' ? JSON.parse(s.days_of_week) : s.days_of_week) : [0, 1, 2, 3, 4, 5, 6],
          isGlobal: !singleLightDbId,
          lightId: s.light,
        }));
        setDisplaySchedules(mapped);
      }
    } catch (err) {
      console.log('Error fetching schedules:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddSchedule = async () => {
    setIsSubmitting(true);
    try {
      // In global mode, create a schedule for each non-gateway light
      const targetLights = isGlobalMode
        ? nonGatewayLights.map(l => l.dbId)
        : [singleLightDbId];

      for (const lightDbId of targetLights) {
        const payload = {
          light: lightDbId,
          is_periodic: repeat === 'Daily' ? 'daily' : 'custom',
          start_time: onTime,
          stop_time: offTime,
          days_of_week: repeat === 'Daily' ? [0, 1, 2, 3, 4, 5, 6] : selectedDays,
          is_active: true,
          brightness: Math.round(brightness),
        };

        const result = await apiCreateSchedule(payload);
        if (!result.success) {
          Alert.alert('Error', result.error || 'Failed to create schedule');
          setIsSubmitting(false);
          return;
        }
      }

      Alert.alert('Success', 'Schedule created successfully');
      // Refresh schedules
      await fetchSchedules();
    } catch (err) {
      Alert.alert('Error', 'Failed to create schedule');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleSchedule = async (id) => {
    const schedule = displaySchedules.find(s => s.id === id);
    if (!schedule) return;

    const newActiveState = !schedule.isActive;

    // Optimistic update
    setDisplaySchedules(prev =>
      prev.map(s => s.id === id ? { ...s, isActive: newActiveState } : s)
    );

    try {
      const result = await apiUpdateSchedule(schedule.dbId || id, { is_active: newActiveState });
      if (!result.success) {
        // Revert
        setDisplaySchedules(prev =>
          prev.map(s => s.id === id ? { ...s, isActive: !newActiveState } : s)
        );
      }
    } catch (err) {
      console.log('Toggle schedule error:', err);
    }
  };

  const deleteSchedule = async (id) => {
    const schedule = displaySchedules.find(s => s.id === id);
    if (!schedule) return;

    Alert.alert(
      'Delete Schedule',
      'Are you sure you want to delete this schedule?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const result = await apiDeleteSchedule(schedule.dbId || id);
              if (result.success) {
                setDisplaySchedules(prev => prev.filter(s => s.id !== id));
              } else {
                Alert.alert('Error', result.error || 'Failed to delete schedule');
              }
            } catch (err) {
              Alert.alert('Error', 'Failed to delete schedule');
            }
          },
        },
      ]
    );
  };

  const toggleDay = (index) => {
    setSelectedDays(prev => 
      prev.includes(index) ? prev.filter(d => d !== index) : [...prev, index].sort()
    );
  };

  const formatTime12h = (time24) => {
    if (!time24) return '';
    const parts = time24.split(':');
    if (parts.length < 2) return time24;
    let h = parseInt(parts[0], 10);
    const m = parts[1];
    const period = h >= 12 ? 'PM' : 'AM';
    if (h > 12) h -= 12;
    if (h === 0) h = 12;
    return `${h.toString().padStart(2, '0')}:${m} ${period}`;
  };

  const styles = getStyles(colors);

  const renderScheduleForm = () => (
    <>
      <View style={styles.timeInputsRow}>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>{t('switchOnAt', { defaultValue: 'SWITCH ON AT' })}</Text>
          <Pressable style={styles.timeInputContainer} onPress={() => setShowOnTimePicker(true)}>
            <Text style={styles.timeInput}>{formatTime12h(onTime)}</Text>
            <Ionicons name="time-outline" size={16} color={colors.textDark} />
          </Pressable>
        </View>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>{t('switchOffAt', { defaultValue: 'SWITCH OFF AT' })}</Text>
          <Pressable style={styles.timeInputContainer} onPress={() => setShowOffTimePicker(true)}>
            <Text style={styles.timeInput}>{formatTime12h(offTime)}</Text>
            <Ionicons name="time-outline" size={16} color={colors.textDark} />
          </Pressable>
        </View>
      </View>

      <View style={styles.repeatSection}>
        <Text style={styles.inputLabel}>{t('repeat', { defaultValue: 'REPEAT' })}</Text>
        <View style={styles.repeatButtonsRow}>
          {['Daily', 'Weekly', 'Custom'].map(option => (
            <Pressable
              key={option}
              style={[styles.repeatButton, repeat === option && styles.repeatButtonActive]}
              onPress={() => setRepeat(option)}
            >
              <Text style={[styles.repeatButtonText, repeat === option && styles.repeatButtonTextActive]}>
                {t(option.toLowerCase(), { defaultValue: option })}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {(repeat === 'Custom' || repeat === 'Weekly') && (
        <View style={styles.daysSection}>
          <Text style={styles.inputLabel}>{t('days', { defaultValue: 'DAYS' })}</Text>
          <View style={styles.daysRow}>
            {DAY_NAMES.map((day, index) => {
              const isSelected = selectedDays.includes(index);
              return (
                <Pressable
                  key={day}
                  onPress={() => toggleDay(index)}
                  style={[styles.dayCircle, isSelected && styles.dayCircleActive]}
                >
                  <Text style={[styles.dayText, isSelected && styles.dayTextActive]}>{t(day.toLowerCase(), { defaultValue: day })}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.brightnessSection}>
        <View style={styles.brightnessHeader}>
          <Text style={styles.inputLabel}>{t('brightnessLabel', { defaultValue: 'BRIGHTNESS' })}</Text>
          <Text style={styles.brightnessValue}>{Math.round(brightness)}%</Text>
        </View>
        <Slider
          style={{ width: '100%', height: 40 }}
          minimumValue={0}
          maximumValue={100}
          step={1}
          value={brightness}
          onValueChange={setBrightness}
          minimumTrackTintColor={colors.accent}
          maximumTrackTintColor={colors.border}
          thumbTintColor={colors.accent}
        />
      </View>
    </>
  );



  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('schedule', { defaultValue: 'Schedule' })}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="calendar-outline" size={18} color={colors.accent} />
            <Text style={styles.cardTitle}>{t('newSchedule', { defaultValue: 'New Schedule' })}</Text>
          </View>
          
          {renderScheduleForm()}

          <Pressable style={styles.addButton} onPress={handleAddSchedule}>
            <Ionicons name="add" size={18} color={colors.primary} />
            <Text style={styles.addButtonText}>{t('addSchedule', { defaultValue: 'Add Schedule' })}</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>{t('activeSchedules', { defaultValue: 'ACTIVE SCHEDULES' })} ({displaySchedules.length})</Text>
        
        {displaySchedules.map(schedule => (
          <View key={schedule.id} style={styles.scheduleItem}>
            <View style={styles.scheduleItemContent}>
              <View style={styles.scheduleTimes}>
                <Text style={styles.scheduleTimeTextOn}>{formatTime12h(schedule.onTime)}</Text>
                <Text style={styles.scheduleTimeLabel}> {t('statusOn', { defaultValue: 'ON' })} → </Text>
                <Text style={styles.scheduleTimeTextOff}>{formatTime12h(schedule.offTime)}</Text>
                <Text style={styles.scheduleTimeLabel}> {t('statusOff', { defaultValue: 'OFF' })}</Text>
              </View>
              <View style={styles.scheduleBadgeContainer}>
                <View style={styles.scheduleBadge}>
                  <Text style={styles.scheduleBadgeText}>{t(schedule.repeat.toLowerCase(), { defaultValue: schedule.repeat })}</Text>
                </View>
                {schedule.brightness !== undefined && (
                  <View style={styles.scheduleBadge}>
                    <Text style={styles.scheduleBadgeText}>{schedule.brightness}%</Text>
                  </View>
                )}
              </View>
            </View>
            <View style={styles.scheduleItemActions}>
              <AnimatedToggle
                isActive={schedule.isActive}
                onToggle={() => toggleSchedule(schedule.id)}
                activeColor={colors.accent}
                inactiveColor={colors.textMuted}
              />
              <Pressable onPress={() => deleteSchedule(schedule.id)} style={styles.actionButton}>
                <Ionicons name="trash-outline" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>
        ))}
      </ScrollView>

      <CustomTimePicker
        visible={showOnTimePicker}
        initialValue={onTime}
        colors={colors}
        onClose={() => setShowOnTimePicker(false)}
        onSelect={setOnTime}
      />
      <CustomTimePicker
        visible={showOffTimePicker}
        initialValue={offTime}
        colors={colors}
        onClose={() => setShowOffTimePicker(false)}
        onSelect={setOffTime}
      />
    </SafeAreaView>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary },
  header: { height: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md },
  backButton: { padding: Spacing.xs, width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  scrollContent: { padding: Spacing.lg, paddingBottom: Spacing.xl * 2 },
  
  card: { backgroundColor: colors.surface, borderRadius: Roundness.lg, borderWidth: 1, borderColor: colors.border, padding: Spacing.lg, marginBottom: Spacing.xl },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.lg, gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.accent },
  
  timeInputsRow: { flexDirection: 'row', gap: Spacing.lg, marginBottom: Spacing.lg },
  inputGroup: { flex: 1 },
  inputLabel: { fontSize: 10, fontWeight: '700', color: colors.textMuted, marginBottom: Spacing.sm, letterSpacing: 1, textTransform: 'uppercase' },
  timeInputContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surfaceDark, borderWidth: 1, borderColor: colors.border, borderRadius: Roundness.md, paddingHorizontal: Spacing.md, height: 44 },
  timeInput: { color: colors.text, fontSize: 14, fontWeight: '700' },
  
  repeatSection: { marginBottom: Spacing.lg },
  repeatButtonsRow: { flexDirection: 'row', gap: Spacing.sm },
  repeatButton: { flex: 1, height: 40, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surfaceDark, borderWidth: 1, borderColor: colors.border, borderRadius: Roundness.round },
  repeatButtonActive: { backgroundColor: `${colors.accent}20`, borderColor: colors.accent },
  repeatButtonText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  repeatButtonTextActive: { color: colors.accent },

  daysSection: { marginBottom: Spacing.lg },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCircle: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surfaceDark, borderWidth: 1, borderColor: colors.border },
  dayCircleActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  dayText: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  dayTextActive: { color: colors.primary },

  brightnessSection: { marginBottom: Spacing.xl },
  brightnessHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
  brightnessValue: { fontSize: 12, fontWeight: '800', color: colors.accent },

  addButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, height: 48, borderRadius: Roundness.round, gap: 8 },
  addButtonText: { color: colors.primary, fontSize: 14, fontWeight: '800' },

  sectionTitle: { fontSize: 12, fontWeight: '800', color: colors.textMuted, letterSpacing: 1, marginBottom: Spacing.md, textTransform: 'uppercase' },
  
  scheduleItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: Roundness.md, padding: Spacing.md, marginBottom: Spacing.sm },
  scheduleItemContent: { flex: 1, gap: 8 },
  scheduleTimes: { flexDirection: 'row', alignItems: 'center' },
  scheduleTimeTextOn: { fontSize: 14, fontWeight: '800', color: colors.accent },
  scheduleTimeTextOff: { fontSize: 14, fontWeight: '800', color: colors.textDark },
  scheduleTimeLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  scheduleBadgeContainer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  scheduleBadge: { backgroundColor: colors.surfaceDark, paddingHorizontal: 8, paddingVertical: 4, borderRadius: Roundness.round, borderWidth: 1, borderColor: colors.border },
  scheduleBadgeText: { fontSize: 10, fontWeight: '600', color: colors.textMuted },
  scheduleItemActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  actionButton: { padding: 4 },

  globalModalContainer: { flex: 1, justifyContent: 'center', padding: Spacing.lg },
  globalCardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm, gap: 8 },
  globalSubtitle: { fontSize: 12, color: colors.textMuted, marginBottom: Spacing.xl, lineHeight: 18 },
  globalActions: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.sm },
  cancelButton: { flex: 1, height: 48, justifyContent: 'center', alignItems: 'center', borderRadius: Roundness.round, borderWidth: 1, borderColor: colors.border },
  cancelButtonText: { color: colors.textMuted, fontWeight: '700', fontSize: 14 },
  applyButton: { flex: 1, height: 48, justifyContent: 'center', alignItems: 'center', borderRadius: Roundness.round, backgroundColor: colors.accent },
  applyButtonText: { color: colors.primary, fontWeight: '800', fontSize: 14 },
});

export default ScheduleScreen;
