import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors } from '../theme';

export type AuthMode = 'sign_in' | 'first_time';

interface SegmentedSwitcherProps {
  activeMode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
}

export const SegmentedSwitcher: React.FC<SegmentedSwitcherProps> = ({
  activeMode,
  onModeChange,
}) => {
  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onModeChange('sign_in')}
        style={[
          styles.segment,
          activeMode === 'sign_in' && styles.activeSegment,
        ]}
      >
        <Text
          style={[
            styles.segmentText,
            activeMode === 'sign_in' && styles.activeSegmentText,
          ]}
        >
          Sign In
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onModeChange('first_time')}
        style={[
          styles.segment,
          activeMode === 'first_time' && styles.activeSegment,
        ]}
      >
        <Text
          style={[
            styles.segmentText,
            activeMode === 'first_time' && styles.activeSegmentText,
          ]}
        >
          First-Time Access
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginVertical: 14,
  },
  segment: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  activeSegment: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorderLight,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  activeSegmentText: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
});
