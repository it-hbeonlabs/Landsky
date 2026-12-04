import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
  ScrollView,
  Alert,
  Modal,
  ActivityIndicator,
  TextInput,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import AddressService from '../../services/AddressService';
import AllottedZoneCard from '../../components/AllottedZoneCard';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';
import { Roundness } from '../../constants/layout';

export const TeamScreen = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const {
    user,
    activeMembers,
    fetchActiveMembers,
    removeMember,
    pendingAccounts,
    fetchPendingAccounts,
    approveAccount,
    rejectAccount,
    zoneAllotments,
    fetchZoneAllotments,
    allotZone,
  } = useApp();

  const roleLower = String(user?.role || '').toLowerCase().trim();
  const isSuperAdmin = roleLower === 'superadmin';
  const isUser = roleLower === 'user';
  const isInstaller = roleLower === 'installer';
  const canAllot = isSuperAdmin || isUser;

  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [selectedNagarpalika, setSelectedNagarpalika] = useState(null);
  const [selectedWard, setSelectedWard] = useState(null);

  // Active modal: 'member' | 'district' | 'nagarpalika' | 'ward' | null
  const [activePicker, setActivePicker] = useState(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const [allotting, setAllotting] = useState(false);
  const [zoneFeedback, setZoneFeedback] = useState(null);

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

  const openPicker = (type) => {
    setPickerSearch('');
    setActivePicker(type);
  };

  const closePicker = () => {
    Keyboard.dismiss();
    setPickerSearch('');
    setActivePicker(null);
  };

  const loadTeamData = useCallback(() => {
    if (!isInstaller) {
      fetchActiveMembers();
      fetchPendingAccounts();
    } else {
      fetchZoneAllotments();
    }
  }, [isInstaller, fetchActiveMembers, fetchPendingAccounts, fetchZoneAllotments]);

  useEffect(() => {
    loadTeamData();
  }, [loadTeamData]);

  useFocusEffect(
    useCallback(() => {
      loadTeamData();
    }, [loadTeamData])
  );

  // Eligible members for zone allotment based on logged-in role
  const allottableMembers = useMemo(() => {
    if (!Array.isArray(activeMembers)) return [];
    if (isSuperAdmin) {
      return activeMembers.filter((m) => {
        const r = String(m.role || '').toLowerCase();
        return r === 'user' || r === 'installer';
      });
    }
    if (isUser) {
      return activeMembers.filter((m) => String(m.role || '').toLowerCase() === 'installer');
    }
    return [];
  }, [activeMembers, isSuperAdmin, isUser]);

  const selectedMember = useMemo(
    () => allottableMembers.find((m) => Number(m.id) === Number(selectedMemberId)) || null,
    [allottableMembers, selectedMemberId]
  );

  useEffect(() => {
    if (selectedMemberId && !selectedMember) {
      setSelectedMemberId(null);
    }
  }, [selectedMemberId, selectedMember]);

  const districtsList = useMemo(() => AddressService.getDistricts(), []);

  const nagarpalikasList = useMemo(() => {
    if (!selectedDistrict) return [];
    return AddressService.getNagarpalikasByDistrict(selectedDistrict.id);
  }, [selectedDistrict]);

  const wardsList = useMemo(() => {
    if (!selectedNagarpalika) return [];
    return AddressService.getWardsByNagarpalika(selectedNagarpalika.id);
  }, [selectedNagarpalika]);

  const styles = getStyles(colors);

  const formatMemberDisplay = (m) => {
    if (!m) return '';
    const full = [m.first_name, m.last_name].filter(Boolean).join(' ').trim();
    return full || m.username || m.email || `Member #${m.id}`;
  };

  const handleRemove = (id) => {
    Alert.alert(
      t('removeMember', { defaultValue: 'Remove Member' }),
      t('confirmRemoveMember', { defaultValue: 'Are you sure you want to remove this member?' }),
      [
        { text: t('cancel', { defaultValue: 'Cancel' }), style: 'cancel' },
        {
          text: t('remove', { defaultValue: 'Remove' }),
          style: 'destructive',
          onPress: () => removeMember(id),
        },
      ]
    );
  };

  const handleApprove = (id) => {
    approveAccount(id);
  };

  const handleReject = (id) => {
    rejectAccount(id);
  };

  const handleSelectDistrict = (district) => {
    setSelectedDistrict(district);
    setSelectedNagarpalika(null);
    setSelectedWard(null);
    closePicker();
  };

  const handleSelectNagarpalika = (nagarpalika) => {
    setSelectedNagarpalika(nagarpalika);
    setSelectedWard(null);
    closePicker();
  };

  const handleSelectWard = (ward) => {
    setSelectedWard(ward);
    closePicker();
  };

  const handleAllotZone = async () => {
    setZoneFeedback(null);
    if (!selectedMember) {
      setZoneFeedback({
        type: 'error',
        msg: isSuperAdmin
          ? 'Please select a User or Installer.'
          : 'Please select an Installer.',
      });
      return;
    }
    if (!selectedDistrict) {
      setZoneFeedback({
        type: 'error',
        msg: 'Please select a District.',
      });
      return;
    }

    setAllotting(true);
    try {
      const res = await allotZone({
        user_id: selectedMember.id,
        district: selectedDistrict.name,
        nagarpalika: selectedNagarpalika ? selectedNagarpalika.name : null,
        ward: selectedWard ? selectedWard.name : null,
      });
      if (res.success) {
        setSelectedDistrict(null);
        setSelectedNagarpalika(null);
        setSelectedWard(null);
        setZoneFeedback({
          type: 'success',
          msg: `Zone allotted to ${formatMemberDisplay(selectedMember)}.`,
        });
      } else {
        setZoneFeedback({
          type: 'error',
          msg: res.error || 'Failed to allot zone.',
        });
      }
    } finally {
      setAllotting(false);
    }
  };

  const renderPickerContent = () => {
    const q = pickerSearch.trim().toLowerCase();
    const filterItems = (items) => {
      if (!q) return items;
      return items.filter(
        (it) =>
          (it.label && it.label.toLowerCase().includes(q)) ||
          (it.sub && it.sub.toLowerCase().includes(q)) ||
          (it.badge && it.badge.toLowerCase().includes(q))
      );
    };

    if (activePicker === 'member') {
      return {
        title: isSuperAdmin ? 'Select User or Installer' : 'Select Installer',
        searchPlaceholder: 'Search member...',
        emptyText: q ? 'No matching members found.' : 'No eligible members found.',
        items: filterItems(
          allottableMembers.map((m) => ({
            key: String(m.id),
            label: formatMemberDisplay(m),
            sub: m.email,
            badge: String(m.role || '').toUpperCase(),
            selected: Number(m.id) === Number(selectedMemberId),
            onPress: () => {
              setSelectedMemberId(m.id);
              closePicker();
            },
          }))
        ),
      };
    }

    if (activePicker === 'district') {
      return {
        title: 'Select District',
        searchPlaceholder: 'Search district...',
        emptyText: q ? 'No matching districts found.' : 'No districts available.',
        items: filterItems(
          districtsList.map((d) => ({
            key: d.id,
            label: d.name,
            selected: selectedDistrict?.id === d.id,
            onPress: () => handleSelectDistrict(d),
          }))
        ),
      };
    }

    if (activePicker === 'nagarpalika') {
      return {
        title: 'Select Nagarpalika',
        searchPlaceholder: 'Search nagarpalika...',
        emptyText: q ? 'No matching nagarpalikas found.' : 'No Nagarpalikas available for selected District.',
        items: filterItems(
          nagarpalikasList.map((n) => ({
            key: n.id,
            label: n.name,
            selected: selectedNagarpalika?.id === n.id,
            onPress: () => handleSelectNagarpalika(n),
          }))
        ),
      };
    }

    if (activePicker === 'ward') {
      return {
        title: 'Select Ward',
        searchPlaceholder: 'Search ward...',
        emptyText: q ? 'No matching wards found.' : 'No Wards available for selected Nagarpalika.',
        items: filterItems(
          wardsList.map((w) => ({
            key: w.id,
            label: w.name,
            selected: selectedWard?.id === w.id,
            onPress: () => handleSelectWard(w),
          }))
        ),
      };
    }

    return { title: '', searchPlaceholder: 'Search...', emptyText: '', items: [] };
  };

  const pickerData = renderPickerContent();

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.primary} />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('teamManagement', { defaultValue: 'Team Management' })}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.subTitle}>
          {t('teamDesc', { defaultValue: 'Manage users, installers, and pending approvals.' })}
        </Text>

        {/* 1. Pending Approvals Card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(234, 179, 8, 0.1)' }]}>
              <Ionicons name="shield-half-outline" size={20} color="#EAB308" />
            </View>
            <View style={styles.sectionHeaderTextContainer}>
              <Text style={[styles.sectionTitle, { color: '#EAB308' }]}>{t('pendingApprovals', { defaultValue: 'Pending Approvals' })}</Text>
              <Text style={styles.sectionSub}>
                {t('pendingApprovalsDesc', { defaultValue: 'Review access requests for your organization.' })}
              </Text>
            </View>
          </View>

          {pendingAccounts && pendingAccounts.length > 0 ? (
            pendingAccounts.map((account) => (
              <View key={account.id} style={[styles.memberItem, { marginBottom: Spacing.sm }]}>
                <View style={styles.memberInfo}>
                  <View style={styles.memberNameRow}>
                    <Text style={styles.memberName}>{account.username || account.email}</Text>
                    <View style={styles.roleBadge}>
                      <Text style={styles.roleBadgeText}>{account.role?.toUpperCase() || 'USER'}</Text>
                    </View>
                  </View>
                  <View style={styles.memberDetailsRow}>
                    <Ionicons name="mail-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.memberEmail}>{account.email}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: Spacing.xs }}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.actionButton,
                      { backgroundColor: 'rgba(34, 197, 94, 0.1)' },
                      pressed && { backgroundColor: 'rgba(34, 197, 94, 0.2)' },
                    ]}
                    onPress={() => handleApprove(account.id)}
                  >
                    <Ionicons name="checkmark" size={16} color="#22C55E" />
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.actionButton,
                      { backgroundColor: 'rgba(239, 68, 68, 0.1)' },
                      pressed && { backgroundColor: 'rgba(239, 68, 68, 0.2)' },
                    ]}
                    onPress={() => handleReject(account.id)}
                  >
                    <Ionicons name="close" size={16} color={colors.error} />
                  </Pressable>
                </View>
              </View>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="person-outline" size={40} color={colors.textMuted} style={styles.emptyStateIcon} />
              <Text style={styles.emptyStateText}>
                {t('noPendingRequests', { defaultValue: 'No pending account requests at the moment.' })}
              </Text>
            </View>
          )}
        </View>

        {/* 2. Zone Allotment System Card (between Pending Approvals and Active Team Members) */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
              <Ionicons name="location-outline" size={20} color="#10B981" />
            </View>
            <View style={styles.sectionHeaderTextContainer}>
              <Text style={[styles.sectionTitle, { color: '#10B981' }]}>
                {t('zoneAllotmentSystem', { defaultValue: 'Zone Allotment' })}
              </Text>
            </View>
          </View>

          {canAllot ? (
            <View style={styles.zoneForm}>
              <Text style={styles.fieldLabel}>
                {isSuperAdmin ? 'SELECT MEMBER (USER / INSTALLER)' : 'SELECT INSTALLER'}
              </Text>
              <Pressable
                style={styles.selectorButton}
                onPress={() => openPicker('member')}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} ellipsizeMode="tail" style={selectedMember ? styles.selectorText : styles.selectorPlaceholder}>
                    {selectedMember
                      ? `${formatMemberDisplay(selectedMember)} (${String(selectedMember.role || '').toUpperCase()})`
                      : allottableMembers.length === 0
                        ? (isSuperAdmin ? 'No Users or Installers available' : 'No Installers available')
                        : (isSuperAdmin ? 'Choose a User or Installer' : 'Choose an Installer')}
                  </Text>
                </View>
                <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
              </Pressable>

              <Text style={styles.fieldLabel}>DISTRICT</Text>
              <Pressable
                style={styles.selectorButton}
                onPress={() => openPicker('district')}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} ellipsizeMode="tail" style={selectedDistrict ? styles.selectorText : styles.selectorPlaceholder}>
                    {selectedDistrict ? selectedDistrict.name : 'Choose a District'}
                  </Text>
                </View>
                <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
              </Pressable>

              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <Text style={styles.fieldLabel}>NAGARPALIKA</Text>
                  <Pressable
                    style={[
                      styles.selectorButton,
                      (!selectedDistrict || nagarpalikasList.length === 0) && styles.selectorDisabled,
                    ]}
                    onPress={() => {
                      if (!selectedDistrict) {
                        setZoneFeedback({ type: 'error', msg: 'Please select a District first.' });
                        return;
                      }
                      openPicker('nagarpalika');
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 4 }}>
                      <Text numberOfLines={1} ellipsizeMode="tail" style={selectedNagarpalika ? styles.selectorText : styles.selectorPlaceholder}>
                        {selectedNagarpalika
                          ? selectedNagarpalika.name
                          : !selectedDistrict
                            ? 'Select District'
                            : nagarpalikasList.length === 0
                              ? 'None'
                              : 'Nagarpalika'}
                      </Text>
                    </View>
                    <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
                  </Pressable>
                </View>

                <View style={styles.halfCol}>
                  <Text style={styles.fieldLabel}>WARD</Text>
                  <Pressable
                    style={[
                      styles.selectorButton,
                      (!selectedNagarpalika || wardsList.length === 0) && styles.selectorDisabled,
                    ]}
                    onPress={() => {
                      if (!selectedNagarpalika) {
                        setZoneFeedback({ type: 'error', msg: 'Please select a Nagarpalika first.' });
                        return;
                      }
                      openPicker('ward');
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 4 }}>
                      <Text numberOfLines={1} ellipsizeMode="tail" style={selectedWard ? styles.selectorText : styles.selectorPlaceholder}>
                        {selectedWard
                          ? selectedWard.name
                          : !selectedNagarpalika
                            ? 'Select Nagarpalika'
                            : wardsList.length === 0
                              ? 'None'
                              : 'Ward'}
                      </Text>
                    </View>
                    <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              {zoneFeedback && (
                <View
                  style={[
                    styles.feedbackBox,
                    zoneFeedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                  ]}
                >
                  <Text
                    style={[
                      styles.feedbackText,
                      { color: zoneFeedback.type === 'error' ? colors.error : '#10B981' },
                    ]}
                  >
                    {zoneFeedback.msg}
                  </Text>
                </View>
              )}

              <Pressable
                style={({ pressed }) => [
                  styles.allotButton,
                  pressed && { opacity: 0.85 },
                  allotting && { opacity: 0.6 },
                ]}
                onPress={handleAllotZone}
                disabled={allotting}
              >
                {allotting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.allotButtonText}>Allot Zone</Text>
                  </>
                )}
              </Pressable>
            </View>
          ) : (
            /* Installer read-only allotted zones view */
            zoneAllotments && zoneAllotments.length > 0 ? (
              zoneAllotments.map((zone) => (
                <AllottedZoneCard
                  key={zone.id}
                  item={zone}
                  canDelete={false}
                  onDirectionPress={(z) => {
                    const coords = AddressService.getZoneCoordinates({
                      district: z.district || z.location,
                      nagarpalika: z.nagarpalika || z.area,
                      ward: z.ward || z.region,
                    });
                    navigation.navigate('MapScreen', {
                      focusLocation: {
                        ...coords,
                        label: z.zone_name,
                      },
                    });
                  }}
                />
              ))
            ) : (
              <View style={[styles.emptyState, { paddingVertical: Spacing.lg }]}>
                <Ionicons name="map-outline" size={36} color={colors.textMuted} style={styles.emptyStateIcon} />
                <Text style={styles.emptyStateText}>
                  No zones have been allotted to you yet.
                </Text>
              </View>
            )
          )}
        </View>

        {/* 3. Active Team Members Card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(56, 189, 248, 0.1)' }]}>
              <Ionicons name="person-outline" size={20} color="#38BDF8" />
            </View>
            <View style={styles.sectionHeaderTextContainer}>
              <Text style={[styles.sectionTitle, { color: '#38BDF8' }]}>{t('activeTeamMembers', { defaultValue: 'Active Team Members' })}</Text>
              <Text style={styles.sectionSub}>
                {t('activeTeamMembersDesc', { defaultValue: 'Current members in your organization.' })}
              </Text>
            </View>
          </View>

          {activeMembers && activeMembers.length > 0 ? (
            activeMembers.map((member) => (
              <Pressable
                key={member.id}
                style={({ pressed }) => [
                  styles.memberItem,
                  { marginBottom: Spacing.sm },
                  pressed && { opacity: 0.85, borderColor: '#38BDF8' },
                ]}
                onPress={() => navigation.navigate('TeamDetail', { member })}
              >
                <View style={styles.memberInfo}>
                  <View style={styles.memberNameRow}>
                    <Text style={styles.memberName}>
                      {[member.first_name, member.last_name].filter(Boolean).join(' ').trim() || member.username || member.email || 'User'}
                    </Text>
                    <View style={styles.roleBadge}>
                      <Text style={styles.roleBadgeText}>{member.role?.toUpperCase() || 'USER'}</Text>
                    </View>
                  </View>
                  <View style={styles.memberDetailsRow}>
                    <Ionicons name="mail-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.memberEmail}>{member.email}</Text>
                    {member.created_at && (
                      <Text style={styles.memberJoined}>
                        Joined: {new Date(member.created_at).toLocaleDateString()}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs }}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.removeButton,
                      pressed && styles.removeButtonPressed,
                    ]}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      handleRemove(member.id);
                    }}
                  >
                    <Ionicons name="person-remove-outline" size={16} color={colors.error} />
                    <Text style={styles.removeButtonText}>{t('remove', { defaultValue: 'Remove' })}</Text>
                  </Pressable>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </View>
              </Pressable>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="people-outline" size={40} color={colors.textMuted} style={styles.emptyStateIcon} />
              <Text style={styles.emptyStateText}>
                {t('noActiveMembers', { defaultValue: 'No active team members.' })}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Reusable Searchable Flat List Picker Modal */}
      <Modal
        visible={Boolean(activePicker)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closePicker}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.modalBackdrop,
              keyboardHeight > 0 && {
                justifyContent: 'flex-end',
                paddingBottom: Platform.OS === 'android' ? keyboardHeight + 12 : Spacing.lg,
              },
            ]}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={closePicker} />
            <View
              style={[
                styles.modalCard,
                {
                  maxHeight: Math.max(
                    220,
                    Dimensions.get('window').height - keyboardHeight - 96
                  ),
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{pickerData.title}</Text>
                <Pressable onPress={closePicker}>
                  <Ionicons name="close" size={22} color={colors.textMuted} />
                </Pressable>
              </View>

              <View style={styles.searchBar}>
                <Ionicons name="search-outline" size={18} color={colors.textMuted} style={{ marginRight: Spacing.xs }} />
                <TextInput
                  style={styles.searchInput}
                  value={pickerSearch}
                  onChangeText={setPickerSearch}
                  placeholder={pickerData.searchPlaceholder}
                  placeholderTextColor={colors.textMuted}
                  autoCorrect={false}
                />
                {pickerSearch.length > 0 && (
                  <Pressable onPress={() => setPickerSearch('')}>
                    <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                  </Pressable>
                )}
              </View>

              <ScrollView
                style={styles.modalScroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
              >
                {pickerData.items.length === 0 ? (
                  <Text style={[styles.emptyStateText, { paddingVertical: Spacing.lg }]}>
                    {pickerData.emptyText}
                  </Text>
                ) : (
                  pickerData.items.map((item, idx) => {
                    const isLast = idx === pickerData.items.length - 1;
                    return (
                      <Pressable
                        key={item.key}
                        style={({ pressed }) => [
                          styles.modalListItem,
                          isLast && { borderBottomWidth: 0 },
                          pressed && { opacity: 0.7 },
                        ]}
                        onPress={item.onPress}
                      >
                        <View style={{ flex: 1, paddingRight: Spacing.sm }}>
                          <Text style={[styles.modalListText, item.selected && { color: '#10B981' }]}>
                            {item.label}
                          </Text>
                          {item.sub ? <Text style={styles.modalListSub}>{item.sub}</Text> : null}
                        </View>
                        {item.badge ? (
                          <Text style={styles.modalListRole}>{item.badge}</Text>
                        ) : null}
                        {item.selected ? (
                          <Ionicons name="checkmark" size={18} color="#10B981" style={{ marginLeft: Spacing.xs }} />
                        ) : null}
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    height: 56,
    backgroundColor: colors.primary,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Roundness.full,
  },
  pressed: {
    backgroundColor: colors.surface,
  },
  headerTitle: {
    ...Typography.h3,
    color: colors.text,
    fontWeight: '800',
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.md,
  },
  subTitle: {
    ...Typography.body,
    color: colors.textMuted,
    marginBottom: Spacing.xl,
    marginTop: Spacing.sm,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: Roundness.lg,
    padding: Spacing.md,
    marginBottom: Spacing.xl,
    borderWidth: 1.2,
    borderColor: colors.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: Roundness.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  sectionHeaderTextContainer: {
    flex: 1,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    fontSize: 16,
    marginBottom: 2,
  },
  sectionSub: {
    ...Typography.caption,
    color: colors.textMuted,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
  },
  emptyStateIcon: {
    marginBottom: Spacing.sm,
    opacity: 0.5,
  },
  emptyStateText: {
    ...Typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  memberItem: {
    backgroundColor: colors.surfaceDark,
    borderRadius: Roundness.md,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
  },
  memberInfo: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: Spacing.xs,
    gap: Spacing.xs,
  },
  memberName: {
    ...Typography.bodyBold,
    color: colors.text,
    marginRight: Spacing.xs,
  },
  roleBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: Roundness.sm,
  },
  roleBadgeText: {
    ...Typography.caption,
    fontSize: 10,
    color: colors.text,
    fontWeight: '700',
  },
  memberDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  memberEmail: {
    ...Typography.caption,
    color: colors.textMuted,
    marginLeft: 4,
    marginRight: Spacing.md,
  },
  memberJoined: {
    ...Typography.caption,
    color: colors.textMuted,
  },
  removeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Roundness.md,
  },
  removeButtonPressed: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  removeButtonText: {
    ...Typography.caption,
    color: colors.error,
    fontWeight: '600',
    marginLeft: 4,
  },
  actionButton: {
    padding: Spacing.xs,
    borderRadius: Roundness.sm,
    justifyContent: 'center',
    alignItems: 'center',
    width: 32,
    height: 32,
  },
  zoneForm: {
    marginBottom: Spacing.xs,
  },
  fieldLabel: {
    ...Typography.caption,
    color: colors.textMuted,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  selectorButton: {
    backgroundColor: colors.surfaceDark,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: Roundness.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  selectorDisabled: {
    opacity: 0.65,
  },
  selectorText: {
    ...Typography.body,
    color: colors.text,
    fontWeight: '600',
  },
  selectorPlaceholder: {
    ...Typography.body,
    color: colors.textMuted,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  halfCol: {
    flex: 1,
  },
  feedbackBox: {
    padding: Spacing.sm,
    borderRadius: Roundness.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  feedbackError: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  feedbackSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  feedbackText: {
    ...Typography.caption,
    fontWeight: '600',
  },
  allotButton: {
    backgroundColor: '#10B981',
    borderRadius: Roundness.md,
    paddingVertical: Spacing.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  allotButtonText: {
    ...Typography.bodyBold,
    color: '#FFFFFF',
  },
  zoneMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  zoneTag: {
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderRadius: Roundness.sm,
    paddingHorizontal: Spacing.xs + 2,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.2)',
  },
  zoneTagText: {
    ...Typography.caption,
    color: colors.text,
    fontSize: 11,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: Roundness.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    width: '100%',
  },
  modalScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    ...Typography.h3,
    color: colors.text,
    fontWeight: '700',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceDark,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: Roundness.md,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 2,
    marginBottom: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    color: colors.text,
    paddingVertical: 4,
  },
  modalListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalListText: {
    ...Typography.body,
    color: colors.text,
    fontWeight: '600',
  },
  modalListSub: {
    ...Typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  modalListRole: {
    ...Typography.caption,
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '700',
  },
});

export default TeamScreen;
