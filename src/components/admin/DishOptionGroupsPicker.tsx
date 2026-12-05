import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useMenuOptions } from '../../context/MenuOptionsContext';
import { groupRuleText } from '../../utils/menuOptions';

interface Props {
  /** Attached option group ids, in the order customers see them. */
  value: string[];
  onChange: (groupIds: string[]) => void;
  /** Opens the Meal Options manager to create or edit groups. */
  onManage?: () => void;
}

/** Inside a dish editor: which option groups (Bread, Side ...) this dish asks for, in order. */
export const DishOptionGroupsPicker: React.FC<Props> = ({ value, onChange, onManage }) => {
  const { theme } = useTheme();
  const { catalog, isAvailable } = useMenuOptions();
  const byId = new Map(catalog.groups.map((g) => [g.id, g]));
  const attached = value.map((id) => byId.get(id)).filter((g): g is NonNullable<typeof g> => !!g);
  const others = catalog.groups
    .filter((g) => !value.includes(g.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  if (!isAvailable) {
    return (
      <Text style={{ fontSize: 11, color: theme.textMuted }}>
        Meal options (such as the type of bread) switch on once the database has been updated (migration v24).
      </Text>
    );
  }

  return (
    <View style={{ gap: 6 }} testID="dish-option-groups">
      {attached.length === 0 ? (
        <Text style={{ fontSize: 11, color: theme.textMuted }}>No choices asked for this dish.</Text>
      ) : (
        attached.map((group, index) => (
          <View key={group.id} style={[styles.row, { borderColor: theme.surfaceBorder, backgroundColor: theme.surface }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: group.isActive ? theme.textPrimary : theme.textMuted }}>
                {group.name}
                {group.isActive ? '' : ' (switched off)'}
              </Text>
              <Text style={{ fontSize: 11, color: theme.textSecondary }} numberOfLines={1}>
                {groupRuleText(group)} · {group.choices.map((c) => c.name).join(', ') || 'no choices yet'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => move(index, -1)} disabled={index === 0} accessibilityLabel={`Move ${group.name} up`}>
              <Ionicons name="chevron-up" size={16} color={index === 0 ? theme.textMuted : theme.primary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => move(index, 1)} disabled={index === attached.length - 1} accessibilityLabel={`Move ${group.name} down`}>
              <Ionicons name="chevron-down" size={16} color={index === attached.length - 1 ? theme.textMuted : theme.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              testID={`detach-option-group-${group.id}`}
              onPress={() => onChange(value.filter((id) => id !== group.id))}
              accessibilityLabel={`Stop asking for ${group.name}`}
            >
              <Ionicons name="close-circle" size={18} color={theme.error} />
            </TouchableOpacity>
          </View>
        ))
      )}
      {others.length > 0 && (
        <View style={styles.chips}>
          {others.map((group) => (
            <TouchableOpacity
              key={group.id}
              testID={`attach-option-group-${group.id}`}
              onPress={() => onChange([...value, group.id])}
              style={[styles.chip, { borderColor: theme.primary }]}
              accessibilityLabel={`Ask for ${group.name}`}
            >
              <Ionicons name="add" size={12} color={theme.primary} />
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primary }}>{group.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {onManage && (
        <TouchableOpacity onPress={onManage} style={{ alignSelf: 'flex-start' }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: theme.brandGold }}>Create or edit option groups</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 2, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
});
