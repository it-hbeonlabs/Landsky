import React, { useState, useEffect, useRef, memo } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, FlatList, Animated } from 'react-native';
import { Spacing } from '../constants/spacing';
import { Roundness } from '../constants/layout';
import { Ionicons } from '@expo/vector-icons';

const ITEM_HEIGHT = 60;
const VISIBLE_ITEMS = 3;
const PICKER_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;

const WheelPicker = memo(({ data, selectedValue, onValueChangeRef, colors, visible, type }) => {
  const flatListRef = useRef(null);
  const scrolledForVisible = useRef(false);
  
  const initialIndex = Math.max(0, data.indexOf(selectedValue));
  const scrollY = useRef(new Animated.Value(initialIndex * ITEM_HEIGHT)).current;

  useEffect(() => {
    if (!visible) {
      scrolledForVisible.current = false;
    }
  }, [visible]);

  useEffect(() => {
    if (visible && !scrolledForVisible.current && data.includes(selectedValue)) {
      const index = data.indexOf(selectedValue);
      scrollY.setValue(index * ITEM_HEIGHT);
      
      if (flatListRef.current) {
        const timer = setTimeout(() => {
          const node = flatListRef.current.scrollToIndex ? flatListRef.current : flatListRef.current.getNode?.();
          node?.scrollToIndex({ index, animated: false });
        }, 100);
        scrolledForVisible.current = true;
        return () => clearTimeout(timer);
      }
    }
  }, [visible, selectedValue, data, scrollY]);

  const handleScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    { 
      useNativeDriver: true,
      listener: (event) => {
        const offsetY = event.nativeEvent.contentOffset.y;
        let index = Math.round(offsetY / ITEM_HEIGHT);
        index = Math.max(0, Math.min(index, data.length - 1));
        if (onValueChangeRef) {
          onValueChangeRef(data[index]);
        }
      }
    }
  );

  const isPeriod = type === 'period';
  const baseSize = isPeriod ? 24 : 34;

  return (
    <View style={[styles.wheelWrapper, isPeriod && { width: 65 }]}>
      <Animated.FlatList
        ref={flatListRef}
        data={data}
        keyExtractor={(item) => item}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        contentContainerStyle={{ paddingVertical: (PICKER_HEIGHT - ITEM_HEIGHT) / 2 }}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        initialNumToRender={data.length}
        removeClippedSubviews={false}
        getItemLayout={(_, index) => ({
          length: ITEM_HEIGHT,
          offset: ITEM_HEIGHT * index,
          index,
        })}
        renderItem={({ item, index }) => {
          const itemY = index * ITEM_HEIGHT;
          const inputRange = [
            itemY - ITEM_HEIGHT,
            itemY,
            itemY + ITEM_HEIGHT,
          ];

          const opacity = scrollY.interpolate({
            inputRange,
            outputRange: [0.25, 1, 0.25],
            extrapolate: 'clamp',
          });

          const scale = scrollY.interpolate({
            inputRange,
            outputRange: [0.85, 1.3, 0.85],
            extrapolate: 'clamp',
          });

          return (
            <View style={styles.item}>
              <Animated.Text style={[
                styles.itemText, 
                { 
                  color: colors.text,
                  fontSize: baseSize,
                  fontWeight: '700',
                  opacity,
                  transform: [{ scale }]
                }
              ]}>
                {item}
              </Animated.Text>
            </View>
          );
        }}
      />
    </View>
  );
});

const CustomTimePicker = ({ visible, onClose, onSelect, initialValue = '18:00', colors }) => {
  const [selectedHour, setSelectedHour] = useState('6');
  const [selectedMinute, setSelectedMinute] = useState('00');
  const [selectedPeriod, setSelectedPeriod] = useState('pm');

  const selectedHourRef = useRef(selectedHour);
  const selectedMinuteRef = useRef(selectedMinute);
  const selectedPeriodRef = useRef(selectedPeriod);

  useEffect(() => {
    if (visible && initialValue) {
      const parts = initialValue.split(':');
      if (parts.length >= 2) {
        let hour = parseInt(parts[0], 10);
        const min = parts[1];
        let period = 'am';
        
        if (hour >= 12) {
          period = 'pm';
          if (hour > 12) hour -= 12;
        } else if (hour === 0) {
          hour = 12;
        }

        const hourStr = hour.toString();
        
        setSelectedHour(hourStr);
        selectedHourRef.current = hourStr;

        setSelectedMinute(min);
        selectedMinuteRef.current = min;

        setSelectedPeriod(period);
        selectedPeriodRef.current = period;
      }
    }
  }, [visible, initialValue]);

  const hours = Array.from({ length: 12 }, (_, i) => {
    const val = i + 1; // 1 to 12
    return val.toString();
  });
  const minutes = Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0'));
  const periods = ['am', 'pm'];

  const handleConfirm = () => {
    let hour24 = parseInt(selectedHourRef.current, 10);
    const period = selectedPeriodRef.current;
    
    if (period === 'pm' && hour24 < 12) hour24 += 12;
    if (period === 'am' && hour24 === 12) hour24 = 0;
    
    const formattedHour24 = hour24.toString().padStart(2, '0');
    onSelect(`${formattedHour24}:${selectedMinuteRef.current}`);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={[styles.modalContainer, { backgroundColor: colors.surface }]} onPress={e => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Select Time</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.textMuted} />
            </Pressable>
          </View>
          
          <View style={styles.pickerContainer}>
            <WheelPicker
              data={hours}
              selectedValue={selectedHour}
              onValueChangeRef={(val) => { selectedHourRef.current = val; }}
              colors={colors}
              visible={visible}
            />
            
            <View style={styles.separatorWrapper}>
              <Text style={[styles.separator, { color: colors.text }]}>:</Text>
            </View>

            <WheelPicker
              data={minutes}
              selectedValue={selectedMinute}
              onValueChangeRef={(val) => { selectedMinuteRef.current = val; }}
              colors={colors}
              visible={visible}
            />

            <View style={{ width: 10 }} />

            <WheelPicker
              data={periods}
              selectedValue={selectedPeriod}
              onValueChangeRef={(val) => { selectedPeriodRef.current = val; }}
              colors={colors}
              visible={visible}
              type="period"
            />
          </View>

          <View style={styles.footer}>
            <Pressable style={[styles.button, styles.cancelButton]} onPress={onClose}>
              <Text style={[styles.buttonText, { color: colors.text }]}>Cancel</Text>
            </Pressable>
            <Pressable style={[styles.button, { backgroundColor: colors.accent }]} onPress={handleConfirm}>
              <Text style={[styles.buttonText, { color: '#FFF' }]}>Confirm</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  modalContainer: {
    width: '100%',
    borderRadius: Roundness.lg,
    padding: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  pickerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: PICKER_HEIGHT,
    marginVertical: Spacing.xl,
  },
  wheelWrapper: {
    height: PICKER_HEIGHT,
    width: 75,
  },
  item: {
    height: ITEM_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  itemText: {
    textAlign: 'center',
  },
  separatorWrapper: {
    height: PICKER_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  separator: {
    fontSize: 44,
    fontWeight: '800',
    marginHorizontal: Spacing.xs,
    paddingBottom: 6, // Visually center the colon with the numbers
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: Spacing.xl,
    gap: Spacing.sm,
  },
  button: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: Roundness.md,
  },
  cancelButton: {
    backgroundColor: 'transparent',
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
  },
});

export default CustomTimePicker;
