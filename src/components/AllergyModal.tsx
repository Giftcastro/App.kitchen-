import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MenuItem, DeliveryDateOption } from '../types';
import { colors } from '../theme';

interface AllergyModalProps {
  visible: boolean;
  item: MenuItem | null;
  selectedDateOption?: DeliveryDateOption;
  onClose: () => void;
  onConfirm: (item: MenuItem, quantity: number, notes: string) => void;
}

export const AllergyModal: React.FC<AllergyModalProps> = ({
  visible,
  item,
  selectedDateOption,
  onClose,
  onConfirm,
}) => {
  const [quantity, setQuantity] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (visible) {
      setQuantity(1);
      setNotes('');
    }
  }, [visible, item]);

  if (!item) return null;

  const handleIncrement = () => setQuantity((q) => Math.min(20, q + 1));
  const handleDecrement = () => setQuantity((q) => Math.max(1, q - 1));

  const totalCalculated = (quantity * item.price).toFixed(2);
  const dateFormatted = selectedOptionFormatted(selectedDateOption);

  function selectedOptionFormatted(opt?: DeliveryDateOption) {
    if (!opt) return 'Selected Date';
    return `${opt.dayName}, ${opt.dayNumber} ${opt.monthName}`;
  }

  const handleAdd = () => {
    onConfirm(item, quantity, notes);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={styles.bottomSheet}
            >
              {/* Handle Bar */}
              <View style={styles.handleBar} />

              {/* Header */}
              <View style={styles.headerRow}>
                <View style={styles.titleWrapper}>
                  <Text style={styles.dishTitle}>{item.name}</Text>
                  <Text style={styles.unitPriceText}>
                    R {item.price.toFixed(2)} each
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.closeButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              {/* Fixed Recipe Notice Banner */}
              <View style={styles.noticeBanner}>
                <Ionicons name="information-circle" size={18} color={colors.primary} />
                <Text style={styles.noticeText}>
                  Dishes are prepared fresh to standardized recipes. Add-ons or ingredient additions are not supported.
                </Text>
              </View>

              {/* Special Notes & Severe Allergies Textarea */}
              <View style={styles.fieldSection}>
                <Text style={styles.fieldLabel}>Special Notes / Severe Allergies (Optional)</Text>
                <TextInput
                  style={styles.notesInput}
                  placeholder="e.g. Severe peanut allergy (Chef alert only)..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  numberOfLines={3}
                  value={notes}
                  onChangeText={setNotes}
                  maxLength={180}
                  textAlignVertical="top"
                />
              </View>

              {/* Quantity Stepper */}
              <View style={styles.stepperSection}>
                <Text style={styles.stepperLabel}>Quantity</Text>
                <View style={styles.stepperControls}>
                  <TouchableOpacity
                    onPress={handleDecrement}
                    disabled={quantity <= 1}
                    style={[
                      styles.stepperButton,
                      quantity <= 1 && styles.stepperButtonDisabled,
                    ]}
                  >
                    <Ionicons
                      name="remove"
                      size={20}
                      color={quantity <= 1 ? colors.buttonDisabledText : '#FFFFFF'}
                    />
                  </TouchableOpacity>

                  <Text style={styles.quantityNumber}>{quantity}</Text>

                  <TouchableOpacity
                    onPress={handleIncrement}
                    style={styles.stepperButton}
                  >
                    <Ionicons name="add" size={20} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* CTA Button */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleAdd}
                style={styles.ctaButton}
              >
                <Text style={styles.ctaText}>
                  Add to {dateFormatted} Order • R {totalCalculated}
                </Text>
              </TouchableOpacity>
            </KeyboardAvoidingView>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 38 : 24,
    borderTopWidth: 1,
    borderColor: colors.surfaceBorderLight,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 12,
  },
  handleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceBorderLight,
    alignSelf: 'center',
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleWrapper: {
    flex: 1,
    paddingRight: 12,
  },
  dishTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    lineHeight: 24,
  },
  unitPriceText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
    marginTop: 4,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
    borderWidth: 0.8,
    borderRadius: 12,
    padding: 12,
    gap: 10,
    marginBottom: 16,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: colors.textPrimary,
    lineHeight: 17,
  },
  fieldSection: {
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 8,
  },
  notesInput: {
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 12,
    padding: 12,
    color: colors.textPrimary,
    fontSize: 14,
    minHeight: 74,
  },
  stepperSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  stepperLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  stepperButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceHighlight,
    borderWidth: 1,
    borderColor: colors.surfaceBorderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonDisabled: {
    opacity: 0.4,
  },
  quantityNumber: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
    minWidth: 20,
    textAlign: 'center',
  },
  ctaButton: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  ctaText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
});
