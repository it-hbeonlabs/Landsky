import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../context/LanguageContext';
import { Spacing } from '../constants/spacing';
import { Roundness } from '../constants/layout';
import { AddressService } from '../services/AddressService';
import {
  searchStatesFromMap,
  searchDistrictsFromMap,
  searchWardsFromMap,
} from '../services/MapLocationService';

const AddLocationModalContent = ({ onClose, onLocationAdded }) => {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');

  const [selectedState, setSelectedState] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedWard, setSelectedWard] = useState('');
  const [selectedCoords, setSelectedCoords] = useState({});

  const [activePicker, setActivePicker] = useState(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerOptions, setPickerOptions] = useState([]);
  const [loadingPicker, setLoadingPicker] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e?.endCoordinates?.height || 0);
    });
    const onHide = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  useEffect(() => {
    if (!activePicker) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingPicker(true);
      try {
        let results = [];
        if (activePicker === 'state') {
          results = await searchStatesFromMap(pickerSearch, controller.signal);
        } else if (activePicker === 'district') {
          results = await searchDistrictsFromMap(selectedState, pickerSearch, controller.signal);
        } else if (activePicker === 'ward') {
          const knownWards = AddressService.getWardsByDistrictName(selectedDistrict);
          results = await searchWardsFromMap(
            selectedState,
            selectedDistrict,
            pickerSearch,
            knownWards,
            controller.signal
          );
        }
        if (!controller.signal.aborted) {
          setPickerOptions(results);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPicker(false);
        }
      }
    }, pickerSearch.trim() ? 280 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activePicker, pickerSearch, selectedState, selectedDistrict]);

  const openPicker = (type) => {
    setPickerSearch('');
    setPickerOptions([]);
    setActivePicker(type);
  };

  const closePicker = () => {
    Keyboard.dismiss();
    setPickerSearch('');
    setActivePicker(null);
  };

  const handleSelectPickerItem = (opt) => {
    Keyboard.dismiss();
    if (activePicker === 'state') {
      setSelectedState(opt.label);
      setSelectedDistrict('');
      setSelectedWard('');
      setSelectedCoords({});
    } else if (activePicker === 'district') {
      setSelectedDistrict(opt.label);
      setSelectedWard('');
      setSelectedCoords({ lat: opt.lat, lng: opt.lng });
    } else if (activePicker === 'ward') {
      setSelectedWard(opt.label);
      if (opt.lat !== undefined && opt.lng !== undefined) {
        setSelectedCoords({ lat: opt.lat, lng: opt.lng });
      }
    }
    if (actionError) setActionError('');
    setPickerSearch('');
    setActivePicker(null);
  };

  const handleAddSubmit = async () => {
    if (!selectedState.trim()) {
      setActionError('Please select a state.');
      return;
    }
    if (!selectedDistrict.trim()) {
      setActionError('Please select a district.');
      return;
    }
    if (!selectedWard.trim()) {
      setActionError('Please select a ward.');
      return;
    }

    setIsSubmitting(true);
    setActionError('');

    try {
      const result = await AddressService.addLocation({
        state: selectedState,
        district: selectedDistrict,
        ward: selectedWard,
        lat: selectedCoords.lat,
        lng: selectedCoords.lng,
      });
      if (!result.success) {
        setActionError(result.error || 'Failed to add location.');
        return;
      }
      if (onLocationAdded) {
        onLocationAdded(result.districts || AddressService.getDistricts());
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const pickerMeta = useMemo(() => {
    if (activePicker === 'state') {
      return {
        title: 'Select State',
        placeholder: 'Search state from map...',
        selectedValue: selectedState,
      };
    }
    if (activePicker === 'district') {
      return {
        title: 'Select District',
        placeholder: 'Search district from map...',
        selectedValue: selectedDistrict,
      };
    }
    return {
      title: 'Select Ward',
      placeholder: 'Search ward from map...',
      selectedValue: selectedWard,
    };
  }, [activePicker, selectedState, selectedDistrict, selectedWard]);

  const trimmedPickerSearch = pickerSearch.trim();
  const hasExactPickerMatch = pickerOptions.some(
    (o) => o.label.toLowerCase() === trimmedPickerSearch.toLowerCase()
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.modalBackdrop}
    >
      <View
        style={[
          styles.modalBackdropInner,
          activePicker && keyboardHeight > 0 && {
            justifyContent: 'flex-end',
            paddingBottom: Platform.OS === 'android' ? keyboardHeight + 12 : Spacing.lg,
          },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (activePicker) {
              closePicker();
            } else if (!isSubmitting) {
              onClose();
            }
          }}
        />

        {activePicker ? (
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                maxHeight: Math.max(
                  260,
                  Dimensions.get('window').height - keyboardHeight - 96
                ),
              },
            ]}
          >
            <View style={styles.pickerHeader}>
              <Pressable onPress={closePicker} style={styles.pickerBackBtn}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </Pressable>
              <Text style={[styles.modalTitle, { color: colors.text, marginBottom: 0, flex: 1 }]}>
                {pickerMeta.title}
              </Text>
              <Pressable onPress={closePicker}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            <View
              style={[
                styles.pickerSearchBox,
                { backgroundColor: colors.primary, borderColor: colors.border },
              ]}
            >
              <Ionicons name="search-outline" size={18} color={colors.textMuted} style={{ marginRight: Spacing.xs }} />
              <TextInput
                style={[styles.pickerSearchInput, { color: colors.text }]}
                value={pickerSearch}
                onChangeText={setPickerSearch}
                placeholder={pickerMeta.placeholder}
                placeholderTextColor={colors.textMuted}
                autoFocus={true}
                autoCorrect={false}
              />
              {loadingPicker ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : pickerSearch.length > 0 ? (
                <Pressable onPress={() => setPickerSearch('')}>
                  <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              style={styles.pickerScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={true}
            >
              {pickerOptions.length === 0 && !loadingPicker && !trimmedPickerSearch ? (
                <Text style={[styles.pickerEmptyText, { color: colors.textMuted }]}>
                  No map results found. Try typing a name.
                </Text>
              ) : (
                pickerOptions.map((opt, idx) => {
                  const isSelected = opt.label.toLowerCase() === pickerMeta.selectedValue.toLowerCase();
                  const isLast = idx === pickerOptions.length - 1 && !(trimmedPickerSearch && !hasExactPickerMatch);
                  return (
                    <Pressable
                      key={`${opt.value}-${opt.sub || idx}`}
                      style={({ pressed }) => [
                        styles.pickerListItem,
                        { borderBottomColor: colors.border },
                        isLast && { borderBottomWidth: 0 },
                        pressed && { opacity: 0.7 },
                      ]}
                      onPress={() => handleSelectPickerItem(opt)}
                    >
                      <View style={{ flex: 1, paddingRight: Spacing.sm }}>
                        <Text
                          style={[
                            styles.pickerListLabel,
                            { color: isSelected ? colors.accent : colors.text },
                          ]}
                        >
                          {opt.label}
                        </Text>
                        {opt.sub ? (
                          <Text style={[styles.pickerListSub, { color: colors.textMuted }]} numberOfLines={1}>
                            {opt.sub}
                          </Text>
                        ) : null}
                      </View>
                      {isSelected ? (
                        <Ionicons name="checkmark" size={18} color={colors.accent} />
                      ) : null}
                    </Pressable>
                  );
                })
              )}

              {trimmedPickerSearch && !hasExactPickerMatch ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.pickerListItem,
                    { borderBottomWidth: 0 },
                    pressed && { opacity: 0.7 },
                  ]}
                  onPress={() =>
                    handleSelectPickerItem({
                      value: trimmedPickerSearch,
                      label: trimmedPickerSearch,
                    })
                  }
                >
                  <Text style={[styles.pickerListLabel, { color: colors.accent, flex: 1 }]}>
                    Use &ldquo;{trimmedPickerSearch}&rdquo;
                  </Text>
                  <Ionicons name="add-circle-outline" size={18} color={colors.accent} />
                </Pressable>
              ) : null}
            </ScrollView>
          </View>
        ) : (
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('addLocation', { defaultValue: 'Add Location' })}
            </Text>
            <Text style={[styles.modalSubtitle, { color: colors.textMuted }]}>
              Search and select your project location.
            </Text>

            {actionError ? (
              <View style={[styles.errorBanner, { backgroundColor: colors.dangerBg, borderColor: colors.danger }]}>
                <Text style={[styles.errorText, { color: colors.danger }]}>{actionError}</Text>
              </View>
            ) : null}

            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>STATE *</Text>
            <Pressable
              style={[styles.selectorButton, { backgroundColor: colors.primary, borderColor: colors.border }]}
              onPress={() => openPicker('state')}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.selectorText,
                  { color: selectedState ? colors.text : colors.textDark },
                ]}
              >
                {selectedState || 'Select State'}
              </Text>
              <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
            </Pressable>

            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>DISTRICT *</Text>
            <Pressable
              style={[
                styles.selectorButton,
                { backgroundColor: colors.primary, borderColor: colors.border },
                !selectedState && styles.selectorDisabled,
              ]}
              onPress={() => {
                if (!selectedState) {
                  setActionError('Please select a state first.');
                  return;
                }
                openPicker('district');
              }}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.selectorText,
                  { color: selectedDistrict ? colors.text : colors.textDark },
                ]}
              >
                {selectedDistrict || (selectedState ? 'Select District' : 'Select District')}
              </Text>
              <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
            </Pressable>

            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>WARD *</Text>
            <Pressable
              style={[
                styles.selectorButton,
                { backgroundColor: colors.primary, borderColor: colors.border },
                !selectedDistrict && styles.selectorDisabled,
              ]}
              onPress={() => {
                if (!selectedDistrict) {
                  setActionError('Please select a district first.');
                  return;
                }
                openPicker('ward');
              }}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.selectorText,
                  { color: selectedWard ? colors.text : colors.textDark },
                ]}
              >
                {selectedWard || (selectedDistrict ? 'Select Ward' : 'Select Ward')}
              </Text>
              <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
            </Pressable>

            <View style={styles.modalButtons}>
              <Pressable
                disabled={isSubmitting}
                onPress={handleAddSubmit}
                style={({ pressed }) => [
                  styles.modalButton,
                  { backgroundColor: colors.accent },
                  isSubmitting && { opacity: 0.6 },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.modalButtonSaveText}>
                  {isSubmitting ? 'Adding...' : t('add', { defaultValue: 'Add' })}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
};

const AddLocationModal = ({ visible, onClose, onLocationAdded }) => {
  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      {visible ? (
        <AddLocationModalContent onClose={onClose} onLocationAdded={onLocationAdded} />
      ) : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  modalBackdropInner: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Roundness.lg,
    borderWidth: 1.2,
    padding: Spacing.lg,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 12,
    marginBottom: Spacing.md,
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: Roundness.md,
    padding: Spacing.sm,
    marginBottom: Spacing.md,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  selectorButton: {
    height: 46,
    borderWidth: 1.2,
    borderRadius: Roundness.md,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  selectorDisabled: {
    opacity: 0.5,
  },
  selectorText: {
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
    marginRight: Spacing.sm,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Spacing.xs,
  },
  modalButton: {
    paddingVertical: 10,
    paddingHorizontal: Spacing.xl,
    borderRadius: Roundness.md,
    minWidth: 110,
    alignItems: 'center',
  },
  modalButtonSaveText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  pickerBackBtn: {
    marginRight: Spacing.xs,
    padding: 2,
  },
  pickerSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderWidth: 1.2,
    borderRadius: Roundness.md,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  pickerSearchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  pickerScroll: {
    maxHeight: 280,
  },
  pickerEmptyText: {
    textAlign: 'center',
    paddingVertical: Spacing.lg,
    fontSize: 13,
  },
  pickerListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  pickerListLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  pickerListSub: {
    fontSize: 11,
    marginTop: 2,
  },
});

export default AddLocationModal;
