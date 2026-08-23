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
import { useTheme } from '../theme/ThemeContext';

interface AllergyModalProps {
  visible: boolean;
  item?: MenuItem | null;
  dish?: MenuItem | null;
  selectedDateOption?: DeliveryDateOption;
  selectedDateFormatted?: string;
  onClose: () => void;
  onConfirm: (item: MenuItem, quantity: number, notes: string) => void;
}

export const AllergyModal: React.FC<AllergyModalProps> = ({
  visible,
  item,
  dish,
  selectedDateOption,
  selectedDateFormatted,
  onClose,
  onConfirm,
}) => {
  const activeDish = dish || item || null;
  const { theme } = useTheme();
  const [quantity, setQuantity] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (visible) {
      setQuantity(1);
      setNotes('');
    }
  }, [visible, activeDish]);

  if (!activeDish) return null;

  const handleIncrement = () => setQuantity((q) => Math.min(20, q + 1));
  const handleDecrement = () => setQuantity((q) => Math.max(1, q - 1));

  const totalCalculated = (quantity * activeDish.price).toFixed(2);
  const dateFormatted = selectedDateFormatted || (selectedDateOption ? `${selectedDateOption.dayName}, ${selectedDateOption.dayNumber} ${selectedDateOption.monthName}` : 'Selected Date');

  const handleAdd = () => {
    onConfirm(activeDish, quantity, notes);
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
              style={[
                styles.bottomSheet,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.surfaceBorderLight,
                },
              ]}
            >
              {/* Handle Bar */}
              <View style={[styles.handleBar, { backgroundColor: theme.surfaceBorderLight }]} />

              {/* Header */}
              <View style={styles.headerRow}>
                <View style={styles.titleWrapper}>
                  <Text style={[styles.dishTitle, { color: theme.textPrimary }]}>{activeDish.name}</Text>
                  <Text style={[styles.unitPriceText, { color: theme.primary }]}>
                    R {activeDish.price.toFixed(2)} each
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={onClose}
                  style={[styles.closeButton, { backgroundColor: theme.surface }]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={22} color={theme.textSecondary} />
                </TouchableOpacity>
              </View>

              {/* Fixed Recipe Notice Banner */}
              <View
                style={[
                  styles.noticeBanner,
                  {
                    backgroundColor: theme.primaryMuted,
                    borderColor: theme.primary,
                  },
                ]}
              >
                <Ionicons name="information-circle" size={18} color={theme.primary} />
                <Text style={[styles.noticeText, { color: theme.textPrimary }]}>
                  Dishes are prepared fresh to standardized recipes. Add-ons or ingredient additions are not supported.
                </Text>
              </View>

              {/* Special Notes & Severe Allergies Textarea */}
              <View style={styles.fieldSection}>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                  Special Notes / Severe Allergies (Optional)
                </Text>
                <TextInput
                  style={[
                    styles.notesInput,
                    {
                      backgroundColor: theme.inputBackground,
                      borderColor: theme.inputBorder,
                      color: theme.textPrimary,
                    },
                  ]}
                  placeholder="e.g. Severe peanut allergy (Chef alert only)..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  numberOfLines={3}
                  value={notes}
                  onChangeText={setNotes}
                  maxLength={180}
                  textAlignVertical="top"
                />
              </View>

              {/* Quantity Stepper */}
              <View
                style={[
                  styles.stepperSection,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.surfaceBorder,
                  },
                ]}
              >
                <Text style={[styles.stepperLabel, { color: theme.textPrimary }]}>Quantity</Text>
                <View style={styles.stepperControls}>
                  <TouchableOpacity
                    onPress={handleDecrement}
                    disabled={quantity <= 1}
                    style={[
                      styles.stepperButton,
                      {
                        backgroundColor: theme.surfaceHighlight,
                        borderColor: theme.surfaceBorderLight,
                      },
                      quantity <= 1 && styles.stepperButtonDisabled,
                    ]}
                  >
                    <Ionicons
                      name="remove"
                      size={20}
                      color={quantity <= 1 ? theme.buttonDisabledText : theme.textPrimary}
                    />
                  </TouchableOpacity>

                  <Text style={[styles.quantityNumber, { color: theme.textPrimary }]}>{quantity}</Text>

                  <TouchableOpacity
                    onPress={handleIncrement}
                    style={[
                      styles.stepperButton,
                      {
                        backgroundColor: theme.surfaceHighlight,
                        borderColor: theme.surfaceBorderLight,
                      },
                    ]}
                  >
                    <Ionicons name="add" size={20} color={theme.textPrimary} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* CTA Button */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleAdd}
                style={[styles.ctaButton, { backgroundColor: theme.primary }]}
              >
                <Text style={[styles.ctaText, { color: theme.textInverse }]}>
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
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 38 : 24,
    borderTopWidth: 1,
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
    lineHeight: 24,
  },
  unitPriceText: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
    lineHeight: 17,
  },
  fieldSection: {
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  notesInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    minHeight: 74,
  },
  stepperSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  stepperLabel: {
    fontSize: 15,
    fontWeight: '700',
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
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonDisabled: {
    opacity: 0.4,
  },
  quantityNumber: {
    fontSize: 17,
    fontWeight: '800',
    minWidth: 20,
    textAlign: 'center',
  },
  ctaButton: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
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
