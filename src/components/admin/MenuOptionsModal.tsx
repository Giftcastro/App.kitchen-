import React, { useMemo, useState } from 'react';
import { Alert, Modal, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/ThemeContext';
import { useMenuOptions } from '../../context/MenuOptionsContext';
import { OptionChoice, OptionGroup } from '../../types';
import { groupRuleText } from '../../utils/menuOptions';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export interface GroupDraft {
  name: string;
  required: boolean;
  /** How many may be picked at most (and, when required, at least 1). */
  maxChoices: string;
}

/** Checks a group before saving, with the same limits as the database. */
export function groupDraftProblem(draft: GroupDraft, groups: OptionGroup[], exceptId?: string): string | null {
  const name = draft.name.trim().replace(/\s+/g, ' ');
  if (!name) return 'Enter a name, for example Bread.';
  if (name.length > 60) return 'Keep the name to 60 characters or fewer.';
  if (groups.some((g) => g.id !== exceptId && g.name.toLowerCase() === name.toLowerCase())) {
    return `"${name}" already exists. Attach that one to the dish instead.`;
  }
  const max = Number(draft.maxChoices);
  if (!/^\d+$/.test(draft.maxChoices.trim()) || max < 1 || max > 10) return 'Customers can pick from 1 to 10 choices.';
  return null;
}

/** A choice's extra price: empty means R0. Null when it is not a valid amount (R0 to R500). */
export function parseExtraPrice(text: string): number | null {
  const clean = text.trim().replace(/^R\s*/i, '');
  if (clean === '') return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const value = Number(clean);
  return value <= 500 ? value : null;
}

/**
 * Options (v24): reusable groups of choices, such as Bread (White, Brown, Gluten-free).
 * A required group must be answered before the meal can be added. Groups are attached to
 * dishes in each dish's editor. Admins only; the database refuses anyone else.
 */
export const MenuOptionsModal: React.FC<Props> = ({ visible, onClose }) => {
  const { theme, isDark } = useTheme();
  const { catalog, isAvailable, createGroup, updateGroup, deleteGroup, createChoice, updateChoice, deleteChoice } = useMenuOptions();
  const [editingGroupId, setEditingGroupId] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<GroupDraft>({ name: '', required: true, maxChoices: '1' });
  const [newChoice, setNewChoice] = useState({ name: '', price: '' });
  const [choiceEdit, setChoiceEdit] = useState<{ id: string; name: string; price: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => [...catalog.groups].sort((a, b) => a.name.localeCompare(b.name)), [catalog.groups]);
  const editingGroup = editingGroupId && editingGroupId !== 'new' ? catalog.groups.find((g) => g.id === editingGroupId) : undefined;
  const usage = (groupId: string) => catalog.links.filter((l) => l.groupId === groupId).length;

  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    try {
      await action();
      return true;
    } catch (e: any) {
      Alert.alert('Not Saved', e?.message || 'The change could not be saved.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openGroup = (group?: OptionGroup) => {
    setEditingGroupId(group ? group.id : 'new');
    setDraft(
      group
        ? { name: group.name, required: group.minChoices > 0, maxChoices: String(group.maxChoices) }
        : { name: '', required: true, maxChoices: '1' }
    );
    setNewChoice({ name: '', price: '' });
    setChoiceEdit(null);
  };

  const saveGroup = async () => {
    const problem = groupDraftProblem(draft, catalog.groups, editingGroup?.id);
    if (problem) return Alert.alert('Check the Option Group', problem);
    const input = {
      name: draft.name.trim().replace(/\s+/g, ' '),
      minChoices: draft.required ? 1 : 0,
      maxChoices: Number(draft.maxChoices),
    };
    if (editingGroup) {
      await run(() => updateGroup(editingGroup.id, input));
    } else {
      let id = '';
      const ok = await run(async () => {
        id = await createGroup({ ...input, isActive: true });
      });
      if (ok && id) setEditingGroupId(id); // Now add its choices.
    }
  };

  const confirmDeleteGroup = (group: OptionGroup) => {
    const used = usage(group.id);
    Alert.alert(
      `Delete "${group.name}"?`,
      (used > 0 ? `It is removed from ${used} dish${used === 1 ? '' : 'es'}. ` : '') +
        'Orders already placed keep what was chosen. To stop asking for it for now, switch it off instead.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            run(async () => {
              await deleteGroup(group.id);
              setEditingGroupId(null);
            }),
        },
      ]
    );
  };

  const addChoice = () => {
    if (!editingGroup) return;
    const name = newChoice.name.trim().replace(/\s+/g, ' ');
    const price = parseExtraPrice(newChoice.price);
    if (!name) return Alert.alert('Choice Not Added', 'Enter the choice, for example Brown.');
    if (name.length > 60) return Alert.alert('Choice Not Added', 'Keep it to 60 characters or fewer.');
    if (editingGroup.choices.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      return Alert.alert('Choice Not Added', `"${name}" is already a choice.`);
    }
    if (price === null) return Alert.alert('Choice Not Added', 'The extra price must be from R0 to R500, for example 12 or 12.50. Leave it empty for none.');
    const nextOrder = Math.max(0, ...editingGroup.choices.map((c) => c.displayOrder)) + 1;
    run(async () => {
      await createChoice(editingGroup.id, { name, priceDelta: price, isAvailable: true, displayOrder: nextOrder });
      setNewChoice({ name: '', price: '' });
    });
  };

  const saveChoiceEdit = () => {
    if (!choiceEdit || !editingGroup) return;
    const name = choiceEdit.name.trim().replace(/\s+/g, ' ');
    const price = parseExtraPrice(choiceEdit.price);
    if (!name || name.length > 60) return Alert.alert('Choice Not Saved', 'Enter a name of up to 60 characters.');
    if (editingGroup.choices.some((c) => c.id !== choiceEdit.id && c.name.toLowerCase() === name.toLowerCase())) {
      return Alert.alert('Choice Not Saved', `"${name}" is already a choice.`);
    }
    if (price === null) return Alert.alert('Choice Not Saved', 'The extra price must be from R0 to R500.');
    run(async () => {
      await updateChoice(choiceEdit.id, { name, priceDelta: price });
      setChoiceEdit(null);
    });
  };

  const moveChoice = (choices: OptionChoice[], index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= choices.length) return;
    const reordered = [...choices];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    run(() => Promise.all(reordered.map((c, i) => (c.displayOrder === i + 1 ? null : updateChoice(c.id, { displayOrder: i + 1 })))));
  };

  const confirmDeleteChoice = (choice: OptionChoice) =>
    Alert.alert(`Delete "${choice.name}"?`, 'Orders already placed keep it. To stop offering it for now, mark it sold out instead.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteChoice(choice.id)) },
    ]);

  const inputStyle = [styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.surfaceBorder }];
  const sortedChoices = editingGroup
    ? [...editingGroup.choices].sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))
    : [];
  const showEditor = editingGroupId !== null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <BlurView intensity={Platform.OS === 'ios' ? 60 : 95} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} />
        <View style={[styles.card, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
          <View style={styles.header}>
            {showEditor && (
              <TouchableOpacity onPress={() => setEditingGroupId(null)} accessibilityLabel="Back to all option groups">
                <Ionicons name="chevron-back" size={20} color={theme.primary} />
              </TouchableOpacity>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                {!showEditor ? 'Meal Options' : editingGroup ? editingGroup.name : 'New Option Group'}
              </Text>
              <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                {!showEditor
                  ? 'Choices customers make on a meal, such as the type of bread. Attach a group to a dish in its editor.'
                  : 'A required group must be answered before the meal can be added to the basket.'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {!isAvailable ? (
            <Text style={{ fontSize: 12, color: theme.textMuted, textAlign: 'center', paddingVertical: 16 }}>
              Meal options switch on once the database has been updated (migration v24).
            </Text>
          ) : !showEditor ? (
            <>
              <TouchableOpacity
                testID="new-option-group"
                onPress={() => openGroup()}
                style={[styles.addBtn, { backgroundColor: theme.primary, alignSelf: 'flex-start' }]}
              >
                <Ionicons name="add" size={16} color={theme.onPrimary} />
                <Text style={{ color: theme.onPrimary, fontWeight: '800', fontSize: 12 }}>New Option Group</Text>
              </TouchableOpacity>
              <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8 }}>
                {groups.length === 0 ? (
                  <Text style={{ fontSize: 12, color: theme.textMuted, textAlign: 'center', paddingVertical: 16 }}>
                    No option groups yet. Add one, for example Bread with White, Brown and Rye.
                  </Text>
                ) : (
                  groups.map((group) => (
                    <View key={group.id} style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                      <TouchableOpacity style={{ flex: 1 }} onPress={() => openGroup(group)} testID={`option-group-row-${group.id}`}>
                        <Text style={[styles.rowTitle, { color: group.isActive ? theme.textPrimary : theme.textMuted }]} numberOfLines={1}>
                          {group.name}
                        </Text>
                        <Text style={{ fontSize: 11, color: theme.textSecondary }} numberOfLines={2}>
                          {groupRuleText(group)} · {group.choices.length} choice{group.choices.length === 1 ? '' : 's'} · on{' '}
                          {usage(group.id)} dish{usage(group.id) === 1 ? '' : 'es'}
                          {group.choices.length === 0 ? ' · add choices before using it' : ''}
                        </Text>
                      </TouchableOpacity>
                      <Switch
                        value={group.isActive}
                        disabled={busy}
                        onValueChange={(isActive) => { run(() => updateGroup(group.id, { isActive })); }}
                        trackColor={{ false: 'rgba(150, 150, 150, 0.3)', true: theme.primary }}
                        accessibilityLabel={`Ask for ${group.name}`}
                      />
                      <TouchableOpacity onPress={() => confirmDeleteGroup(group)} accessibilityLabel={`Delete ${group.name}`}>
                        <Ionicons name="trash-outline" size={16} color={theme.error} />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </ScrollView>
            </>
          ) : (
            <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
              <Text style={[styles.label, { color: theme.brandGold }]}>Name customers see</Text>
              <TextInput
                testID="option-group-name"
                value={draft.name}
                onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
                placeholder="e.g. Bread"
                placeholderTextColor={theme.textMuted}
                maxLength={60}
                style={inputStyle}
              />
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>Customer must choose</Text>
                  <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                    On for things the kitchen must know, such as the bread. Off for optional extras.
                  </Text>
                </View>
                <Switch
                  testID="option-group-required"
                  value={draft.required}
                  onValueChange={(required) => setDraft((d) => ({ ...d, required }))}
                  trackColor={{ false: 'rgba(150, 150, 150, 0.3)', true: theme.primary }}
                />
              </View>
              <Text style={[styles.label, { color: theme.brandGold }]}>Most a customer can pick (1 = pick one)</Text>
              <TextInput
                testID="option-group-max"
                value={draft.maxChoices}
                onChangeText={(maxChoices) => setDraft((d) => ({ ...d, maxChoices }))}
                keyboardType="number-pad"
                maxLength={2}
                style={[inputStyle, { width: 80 }]}
              />
              <TouchableOpacity
                testID="option-group-save"
                disabled={busy}
                onPress={saveGroup}
                style={[styles.addBtn, { backgroundColor: theme.primary, alignSelf: 'flex-start', opacity: busy ? 0.6 : 1 }]}
              >
                <Text style={{ color: theme.onPrimary, fontWeight: '800', fontSize: 12 }}>
                  {editingGroup ? 'Save Group' : 'Create Group, then Add Choices'}
                </Text>
              </TouchableOpacity>

              {editingGroup && (
                <>
                  <Text style={[styles.label, { color: theme.brandGold, marginTop: 6 }]}>Choices</Text>
                  {sortedChoices.length === 0 && (
                    <Text style={{ fontSize: 12, color: theme.error }}>
                      Add at least one choice. A required group with no choices stops its dishes being ordered.
                    </Text>
                  )}
                  {sortedChoices.map((choice, index) => (
                    <View key={choice.id} style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                      {choiceEdit?.id === choice.id ? (
                        <>
                          <TextInput
                            value={choiceEdit.name}
                            onChangeText={(name) => setChoiceEdit({ ...choiceEdit, name })}
                            maxLength={60}
                            style={[inputStyle, { flex: 1 }]}
                          />
                          <TextInput
                            value={choiceEdit.price}
                            onChangeText={(price) => setChoiceEdit({ ...choiceEdit, price })}
                            keyboardType="decimal-pad"
                            placeholder="+R"
                            placeholderTextColor={theme.textMuted}
                            style={[inputStyle, { width: 70 }]}
                          />
                          <TouchableOpacity onPress={saveChoiceEdit} disabled={busy} accessibilityLabel="Save choice">
                            <Ionicons name="checkmark-circle" size={22} color={theme.primary} />
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => setChoiceEdit(null)} accessibilityLabel="Cancel">
                            <Ionicons name="close-circle" size={22} color={theme.textMuted} />
                          </TouchableOpacity>
                        </>
                      ) : (
                        <>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.rowTitle, { color: choice.isAvailable ? theme.textPrimary : theme.textMuted }]} numberOfLines={1}>
                              {choice.name}
                            </Text>
                            <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                              {choice.priceDelta > 0 ? `+ R ${choice.priceDelta.toFixed(2)}` : 'No extra charge'}
                              {choice.isAvailable ? '' : ' · sold out'}
                            </Text>
                          </View>
                          <TouchableOpacity onPress={() => moveChoice(sortedChoices, index, -1)} disabled={busy || index === 0} accessibilityLabel={`Move ${choice.name} up`}>
                            <Ionicons name="chevron-up" size={16} color={index === 0 ? theme.textMuted : theme.primary} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => moveChoice(sortedChoices, index, 1)}
                            disabled={busy || index === sortedChoices.length - 1}
                            accessibilityLabel={`Move ${choice.name} down`}
                          >
                            <Ionicons name="chevron-down" size={16} color={index === sortedChoices.length - 1 ? theme.textMuted : theme.primary} />
                          </TouchableOpacity>
                          <Switch
                            value={choice.isAvailable}
                            disabled={busy}
                            onValueChange={(isAvailable) => { run(() => updateChoice(choice.id, { isAvailable })); }}
                            trackColor={{ false: 'rgba(150, 150, 150, 0.3)', true: theme.primary }}
                            accessibilityLabel={`${choice.name} in stock`}
                          />
                          <TouchableOpacity
                            onPress={() => setChoiceEdit({ id: choice.id, name: choice.name, price: choice.priceDelta ? choice.priceDelta.toFixed(2) : '' })}
                            accessibilityLabel={`Edit ${choice.name}`}
                          >
                            <Ionicons name="pencil" size={16} color={theme.primary} />
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => confirmDeleteChoice(choice)} accessibilityLabel={`Delete ${choice.name}`}>
                            <Ionicons name="trash-outline" size={16} color={theme.error} />
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  ))}
                  <View style={styles.addRow}>
                    <TextInput
                      testID="new-choice-name"
                      value={newChoice.name}
                      onChangeText={(name) => setNewChoice((c) => ({ ...c, name }))}
                      placeholder="New choice, e.g. Brown"
                      placeholderTextColor={theme.textMuted}
                      maxLength={60}
                      onSubmitEditing={addChoice}
                      style={[inputStyle, { flex: 1 }]}
                    />
                    <TextInput
                      testID="new-choice-price"
                      value={newChoice.price}
                      onChangeText={(price) => setNewChoice((c) => ({ ...c, price }))}
                      placeholder="+R 0"
                      placeholderTextColor={theme.textMuted}
                      keyboardType="decimal-pad"
                      style={[inputStyle, { width: 70 }]}
                    />
                    <TouchableOpacity
                      testID="add-choice"
                      disabled={busy}
                      onPress={addChoice}
                      style={[styles.addBtn, { backgroundColor: theme.primary, opacity: busy ? 0.6 : 1 }]}
                    >
                      <Ionicons name="add" size={16} color={theme.onPrimary} />
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity onPress={() => confirmDeleteGroup(editingGroup)} style={{ alignSelf: 'flex-start', marginTop: 6 }}>
                    <Text style={{ color: theme.error, fontWeight: '700', fontSize: 12 }}>Delete this group</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          )}

          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 460, borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontSize: 17, fontWeight: '800', marginBottom: 2 },
  label: { fontSize: 12, fontWeight: '700' },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { height: 38, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, fontSize: 13 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 38, paddingHorizontal: 12, borderRadius: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  rowTitle: { fontSize: 13, fontWeight: '700' },
  closeBtn: { alignItems: 'center', paddingVertical: 10 },
});
