import React, { useState } from 'react';
import { Alert, Modal, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/ThemeContext';
import { useCycleMenu } from '../../context/CycleMenuContext';
import { DietaryTagDef } from '../../types';

interface Props {
  visible: boolean;
  onClose: () => void;
}

/**
 * The dietary tag list (Halaal, Vegetarian ...), shared by Standard Classics and Chef's Choice.
 * Renaming or deleting a tag updates every dish that has it (database rule, v21).
 */
export const DietaryTagsModal: React.FC<Props> = ({ visible, onClose }) => {
  const { theme, isDark } = useTheme();
  const { dietaryTags, addDietaryTag, updateDietaryTag, deleteDietaryTag } = useCycleMenu();
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e: any) {
      Alert.alert('Not Saved', e?.message || 'The change could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const validName = (name: string, exceptId?: string): string | null => {
    const clean = name.trim();
    if (!clean) return 'Enter a tag name.';
    if (clean.length > 40) return 'Keep tag names to 40 characters or fewer.';
    if (dietaryTags.some((t) => t.id !== exceptId && t.name.toLowerCase() === clean.toLowerCase())) {
      return `"${clean}" is already in the list.`;
    }
    return null;
  };

  const handleAdd = () => {
    const problem = validName(newName);
    if (problem) return Alert.alert('Tag Not Added', problem);
    run(async () => {
      await addDietaryTag(newName.trim());
      setNewName('');
    });
  };

  const handleRename = () => {
    if (!editing) return;
    const problem = validName(editing.name, editing.id);
    if (problem) return Alert.alert('Tag Not Renamed', problem);
    run(async () => {
      await updateDietaryTag(editing.id, { name: editing.name.trim() });
      setEditing(null);
    });
  };

  const handleDelete = (tag: DietaryTagDef) =>
    Alert.alert(
      `Delete "${tag.name}"?`,
      'It is removed from every dish that has it, on both menus. To stop using it but keep it on existing dishes, switch it off instead.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteDietaryTag(tag.id)) },
      ]
    );

  const sorted = [...dietaryTags].sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <BlurView intensity={Platform.OS === 'ios' ? 60 : 95} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} />
        <View style={[styles.card, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>Dietary Tags</Text>
              <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                Used on both menus. Switched-off tags stay on existing dishes but cannot be picked.
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.addRow}>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="New tag, e.g. Keto"
              placeholderTextColor={theme.textMuted}
              maxLength={40}
              onSubmitEditing={handleAdd}
              style={[styles.input, { flex: 1, color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
            />
            <TouchableOpacity
              disabled={busy}
              onPress={handleAdd}
              style={[styles.addBtn, { backgroundColor: theme.primary, opacity: busy ? 0.6 : 1 }]}
            >
              <Ionicons name="add" size={16} color={theme.onPrimary} />
              <Text style={{ color: theme.onPrimary, fontWeight: '800', fontSize: 12 }}>Add</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 8 }}>
            {sorted.length === 0 ? (
              <Text style={{ fontSize: 12, color: theme.textMuted, textAlign: 'center', paddingVertical: 16 }}>
                The tag list loads once the database has been updated (migration v21).
              </Text>
            ) : (
              sorted.map((tag) => (
                <View key={tag.id} style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                  {editing?.id === tag.id ? (
                    <TextInput
                      value={editing.name}
                      onChangeText={(name) => setEditing({ id: tag.id, name })}
                      autoFocus
                      maxLength={40}
                      onSubmitEditing={handleRename}
                      style={[styles.input, { flex: 1, color: theme.textPrimary, borderColor: theme.primary }]}
                    />
                  ) : (
                    <Text style={[styles.tagName, { color: tag.isActive ? theme.textPrimary : theme.textMuted }]} numberOfLines={1}>
                      {tag.name}
                    </Text>
                  )}
                  {editing?.id === tag.id ? (
                    <>
                      <TouchableOpacity onPress={handleRename} disabled={busy} accessibilityLabel="Save name">
                        <Ionicons name="checkmark-circle" size={22} color={theme.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setEditing(null)} accessibilityLabel="Cancel">
                        <Ionicons name="close-circle" size={22} color={theme.textMuted} />
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <Switch
                        value={tag.isActive}
                        disabled={busy}
                        onValueChange={(isActive) => run(() => updateDietaryTag(tag.id, { isActive }))}
                        trackColor={{ false: 'rgba(150, 150, 150, 0.3)', true: theme.primary }}
                        accessibilityLabel={`${tag.name} can be picked`}
                      />
                      <TouchableOpacity onPress={() => setEditing({ id: tag.id, name: tag.name })} accessibilityLabel={`Rename ${tag.name}`}>
                        <Ionicons name="pencil" size={16} color={theme.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleDelete(tag)} accessibilityLabel={`Delete ${tag.name}`}>
                        <Ionicons name="trash-outline" size={16} color={theme.error} />
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              ))
            )}
          </ScrollView>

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
  card: { width: '100%', maxWidth: 420, borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontSize: 17, fontWeight: '800', marginBottom: 2 },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { height: 38, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, fontSize: 13 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 38, paddingHorizontal: 12, borderRadius: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  tagName: { flex: 1, fontSize: 13, fontWeight: '700' },
  closeBtn: { alignItems: 'center', paddingVertical: 10 },
});
