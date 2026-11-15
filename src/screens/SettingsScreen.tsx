import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Switch, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { BrandTheme } from '../types';
import { SubPageHeader } from '../components/SubPageHeader';
import { PushStatus, getPushStatus, enablePush, disablePush } from '../services/pushNotifications';

interface SettingsScreenProps {
  onBack: () => void;
}

const isIosBrowser = () =>
  Platform.OS === 'web' && typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent || '');

/** Why push is not on, in the customer's words. Null when there is nothing to explain. */
function pushNotice(status: PushStatus | null): string | null {
  switch (status) {
    case 'blocked':
      return Platform.OS === 'web'
        ? 'Notifications are blocked for this site. Allow them in your browser’s site settings, then turn this on again.'
        : 'Notifications are turned off for Kitchen Co. in your phone’s Settings. Allow them there, then turn this on again.';
    case 'unsupported':
      return isIosBrowser()
        ? 'On iPhone and iPad, tap Share › Add to Home Screen, open Kitchen Co. from your Home Screen, then turn this on.'
        : 'This browser cannot show notifications. Messages still appear in Kitchen Messages.';
    case 'not_configured':
      return 'Notifications are not available in this version of the app yet. Messages still appear in Kitchen Messages.';
    default:
      return null;
  }
}

/** App preferences, opened from Profile › Settings. */
export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onBack }) => {
  const { theme, isDark, setThemeMode, brandTheme, setBrandTheme, brandThemes } = useTheme();
  const { currentUser } = useAuth();
  const isStaff = currentUser?.role === 'admin' || currentUser?.role === 'chef';

  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [isPushBusy, setIsPushBusy] = useState<boolean>(false);

  useEffect(() => {
    let alive = true;
    getPushStatus()
      .then((s) => alive && setPushStatus(s))
      .catch(() => alive && setPushStatus('off'));
    return () => {
      alive = false;
    };
  }, []);

  const onTogglePush = async (next: boolean) => {
    if (isPushBusy) return;
    setIsPushBusy(true);
    // Show the change at once; correct it if the phone or browser refuses.
    setPushStatus(next ? 'on' : 'off');
    try {
      if (next) {
        setPushStatus(await enablePush());
      } else {
        await disablePush();
        setPushStatus('off');
      }
    } catch {
      setPushStatus(await getPushStatus().catch(() => 'off' as PushStatus));
    } finally {
      setIsPushBusy(false);
    }
  };

  const pushUnavailable = pushStatus === 'unsupported' || pushStatus === 'not_configured';
  const notice = pushNotice(pushStatus);
  const switchColors = {
    trackColor: { false: theme.inputBorder, true: theme.primary },
    thumbColor: Platform.OS === 'android' ? theme.textInverse : undefined,
    ...(Platform.OS === 'web' ? ({ activeThumbColor: theme.onPrimary } as object) : {}),
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      <SubPageHeader title="Settings" subtitle="App preferences for this device" onBack={onBack} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>NOTIFICATIONS</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={[styles.switchTitle, { color: theme.textPrimary }]}>Push Notifications</Text>
              <Text style={[styles.switchSubtitle, { color: theme.textSecondary }]}>
                Alerts for 10:00 AM dispatch reminders and 12:00 PM drop-offs
              </Text>
            </View>
            <Switch
              testID="push-switch"
              value={pushStatus === 'on'}
              disabled={isPushBusy || pushStatus === null || pushUnavailable || isStaff}
              onValueChange={onTogglePush}
              {...switchColors}
            />
          </View>
          {isStaff ? (
            <Text style={[styles.notice, { color: theme.textMuted }]}>
              Push notifications go to customer accounts. Staff see every message in Admin › Notifications.
            </Text>
          ) : notice ? (
            <View style={[styles.noticeBox, { backgroundColor: theme.goldWarningSurface, borderColor: theme.goldWarningBorder }]}>
              <Ionicons name="information-circle-outline" size={16} color={theme.textPrimary} />
              <Text style={[styles.noticeText, { color: theme.textPrimary }]}>{notice}</Text>
            </View>
          ) : pushStatus === 'on' ? (
            <Text style={[styles.notice, { color: theme.textMuted }]}>
              Tapping a notification opens the order or message it is about.
            </Text>
          ) : null}
        </View>

        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>APPEARANCE</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={[styles.switchTitle, { color: theme.textPrimary }]}>Dark Interface Mode</Text>
              <Text style={[styles.switchSubtitle, { color: theme.textSecondary }]}>
                Switch between high-contrast light and dark OLED themes
              </Text>
            </View>
            <Switch value={isDark} onValueChange={(val) => setThemeMode(val ? 'dark' : 'light')} {...switchColors} />
          </View>

          <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

          <View>
            <Text style={[styles.switchTitle, { color: theme.textPrimary }]}>Brand Theme</Text>
            <Text style={[styles.switchSubtitle, { color: theme.textSecondary, marginBottom: 10 }]}>
              Mediterranean Pantry or Ink &amp; Cream palette
            </Text>
            <View style={styles.themeButtonsRow}>
              {brandThemes.map((bt) => {
                const isSelected = brandTheme === bt.key;
                return (
                  <TouchableOpacity
                    key={bt.key}
                    onPress={() => setBrandTheme(bt.key as BrandTheme)}
                    activeOpacity={0.8}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    style={[
                      styles.themeCardBtn,
                      {
                        backgroundColor: isSelected ? theme.primaryMuted : theme.chipBg,
                        borderColor: isSelected ? theme.primary : theme.surfaceBorder,
                      },
                    ]}
                  >
                    <View style={[styles.colorSwatch, { backgroundColor: bt.swatch }]} />
                    <Text style={[styles.themeCardBtnText, { color: theme.textPrimary }]} numberOfLines={2}>
                      {bt.label}
                    </Text>
                    {isSelected && <Ionicons name="checkmark-circle" size={16} color={theme.primary} style={styles.check} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 110, gap: 16 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, marginTop: 4, marginBottom: -8 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
  switchText: { flex: 1, minWidth: 0 },
  switchTitle: { fontSize: 13, fontWeight: '700' },
  switchSubtitle: { fontSize: 11, marginTop: 2 },
  divider: { height: 1, marginVertical: 12 },
  notice: { fontSize: 11, marginTop: 8, lineHeight: 15 },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  noticeText: { flex: 1, fontSize: 11, lineHeight: 15 },
  themeButtonsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  themeCardBtn: {
    flexGrow: 1,
    flexBasis: 140,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  colorSwatch: { width: 14, height: 14, borderRadius: 7, marginRight: 6 },
  themeCardBtnText: { flex: 1, fontSize: 11, fontWeight: '700' },
  check: { marginLeft: 6 },
});
