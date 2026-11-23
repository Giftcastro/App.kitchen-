import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Switch, TextInput, TouchableOpacity, Alert, Platform } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { fetchAutomationJobsFromDb, adminSetAutomationJobInDb } from '../../services/supabaseDataService';
import {
  AutomationJob,
  AutomationJobKey,
  AUTOMATION_JOB_INFO,
  AUTOMATION_JOB_ORDER,
  jobTimeProblem,
  normalizeJobTime,
} from '../../utils/automationJobs';

/**
 * Admins set when each automatic job runs (weekdays, SAST) and switch it on or off.
 * Saved through admin_set_automation_job (migration v25), which re-checks every rule.
 */
export const AutomationJobsCard: React.FC = () => {
  const { theme } = useTheme();
  // undefined while loading; null if the jobs could not be read.
  const [jobs, setJobs] = useState<AutomationJob[] | null | undefined>(undefined);
  const [timeDrafts, setTimeDrafts] = useState<Partial<Record<AutomationJobKey, string>>>({});
  const [savingKey, setSavingKey] = useState<AutomationJobKey | null>(null);

  useEffect(() => {
    fetchAutomationJobsFromDb().then(setJobs);
  }, []);

  if (jobs === undefined) {
    return <Text style={[styles.desc, { color: theme.textMuted }]}>Loading automatic jobs...</Text>;
  }
  if (jobs === null || jobs.length === 0) {
    return (
      <Text style={[styles.desc, { color: theme.error }]}>
        Automatic job times could not be read. They become adjustable once migration v25 has been run on the database.
      </Text>
    );
  }

  const save = async (key: AutomationJobKey, enabled: boolean, runAtInput: string) => {
    const problem = jobTimeProblem(key, runAtInput, enabled, jobs);
    if (problem) {
      Alert.alert('Not Saved', problem);
      return;
    }
    const runAt = normalizeJobTime(runAtInput)!;
    setSavingKey(key);
    const result = await adminSetAutomationJobInDb(key, enabled, runAt);
    setSavingKey(null);
    if (!result.ok) {
      Alert.alert('Not Saved', result.message);
      return;
    }
    setJobs((prev) => (prev ?? []).map((j) => (j.key === key ? result.job : j)));
    setTimeDrafts((prev) => ({ ...prev, [key]: undefined }));
    const title = AUTOMATION_JOB_INFO[key].title;
    Alert.alert(
      'Saved ✓',
      !enabled
        ? `${title} is switched off. Nothing will run until it is switched on again.`
        : result.job.lastResult === 'starts tomorrow'
          ? `${title} now runs at ${runAt} on weekdays. That time has passed today, so it starts on the next weekday.`
          : `${title} now runs at ${runAt} on weekdays.`
    );
  };

  return (
    <View style={{ gap: 10 }}>
      {AUTOMATION_JOB_ORDER.map((key) => {
        const job = jobs.find((j) => j.key === key);
        if (!job) return null;
        const info = AUTOMATION_JOB_INFO[key];
        const draft = timeDrafts[key];
        const changed = draft !== undefined && normalizeJobTime(draft) !== job.runAt;
        const busy = savingKey === key;
        return (
          <View key={key} style={[styles.jobBox, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
            <View style={styles.row}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>{info.title}</Text>
              <Switch
                value={job.enabled}
                disabled={busy}
                onValueChange={(value) => save(key, value, draft ?? job.runAt)}
                trackColor={{ false: 'rgba(150, 150, 150, 0.3)', true: theme.primary }}
                {...(Platform.OS === 'web' ? ({ activeThumbColor: theme.onPrimary } as object) : {})}
                accessibilityLabel={`${info.title}: ${job.enabled ? 'on' : 'off'}`}
              />
            </View>
            <Text style={[styles.desc, { color: theme.textSecondary }]}>{info.description}</Text>
            <View style={styles.row}>
              <Text style={[styles.desc, { color: theme.textSecondary }]}>
                Weekdays at (SAST, {info.earliest} to {info.latest}):
              </Text>
              <TextInput
                value={draft ?? job.runAt}
                onChangeText={(text) => setTimeDrafts((prev) => ({ ...prev, [key]: text }))}
                placeholder="HH:MM"
                placeholderTextColor={theme.textMuted}
                maxLength={5}
                keyboardType="numbers-and-punctuation"
                accessibilityLabel={`${info.title} time`}
                style={[styles.timeInput, { color: theme.textPrimary, borderColor: theme.surfaceBorder, backgroundColor: theme.surface }]}
              />
            </View>
            {changed && (
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={busy}
                onPress={() => save(key, job.enabled, draft!)}
                style={[styles.saveBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={{ color: theme.onPrimary, fontSize: 12, fontWeight: '800' }}>
                  {busy ? 'Saving...' : 'Save time'}
                </Text>
              </TouchableOpacity>
            )}
            <Text style={[styles.desc, { color: theme.textMuted }]}>
              {job.enabled ? 'On' : 'Off'}
              {job.lastRunOn ? ` · last run ${job.lastRunOn}: ${job.lastResult ?? ''}` : ' · has not run yet'}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  jobBox: { padding: 12, borderRadius: 10, borderWidth: 1, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 12, fontWeight: '800', flex: 1 },
  desc: { fontSize: 11, lineHeight: 16, flexShrink: 1 },
  timeInput: { width: 72, height: 34, borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, fontSize: 13, textAlign: 'center' },
  saveBtn: { height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
