import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { SeriesBucket, ShareSegment } from '../../utils/reportAnalytics';

// Charts are drawn with plain Views, so they render the same on web, iOS and Android with no
// native chart library to install.

const rand = (n: number) => `R ${n.toFixed(2)}`;

const compactRand = (n: number): string => {
  if (n >= 1000000) return `R ${(n / 1000000).toFixed(1)}m`;
  if (n >= 1000) return `R ${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return `R ${Math.round(n)}`;
};

/** A round number at or above `max`, so the axis reads 500 or 2 000 rather than 1 837.4. */
export function niceCeiling(max: number): number {
  if (max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const scaled = max / magnitude;
  const step = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10;
  return step * magnitude;
}

// ── Revenue over time ────────────────────────────────────────────────────

const PLOT_HEIGHT = 150;

export const RevenueBarChart: React.FC<{ buckets: SeriesBucket[] }> = ({ buckets }) => {
  const { theme } = useTheme();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // A bar picked under one filter may not exist under the next.
  useEffect(() => setSelectedKey(null), [buckets]);

  const peak = Math.max(0, ...buckets.map((b) => b.revenue));
  // Headroom above the tallest bar leaves space for its value.
  const top = niceCeiling(peak * 1.12);
  const selected = buckets.find((b) => b.key === selectedKey) || null;
  const labelEvery = Math.max(1, Math.ceil(buckets.length / 6));

  if (buckets.length === 0 || buckets.every((b) => b.revenue === 0)) {
    return (
      <Text style={[styles.empty, { color: theme.textMuted }]}>
        No sales for these filters. Try a longer period or clear a filter.
      </Text>
    );
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.plotRow}>
        {/* Axis: three reference values, kept quiet. */}
        <View style={styles.axis}>
          {[top, top / 2, 0].map((v) => (
            <Text key={v} style={[styles.axisText, { color: theme.textMuted }]}>
              {compactRand(v)}
            </Text>
          ))}
        </View>

        <View style={styles.plot}>
          {[0, 0.5, 1].map((f) => (
            <View
              key={f}
              pointerEvents="none"
              style={[styles.gridLine, { top: PLOT_HEIGHT * f, backgroundColor: theme.surfaceBorder }]}
            />
          ))}
          <View style={styles.bars}>
            {buckets.map((b) => {
              const height = b.revenue > 0 ? Math.max(2, (b.revenue / top) * PLOT_HEIGHT) : 0;
              const dimmed = selected !== null && selected.key !== b.key;
              return (
                <TouchableOpacity
                  key={b.key}
                  activeOpacity={0.7}
                  onPress={() => setSelectedKey(selectedKey === b.key ? null : b.key)}
                  style={styles.barSlot}
                  accessibilityRole="button"
                  accessibilityLabel={`${b.longLabel}: ${rand(b.revenue)}, ${b.orders} orders, ${b.meals} meals`}
                >
                  {/* With few bars there is room to print each value; with many, only the peak. */}
                  {b.revenue > 0 && (buckets.length <= 8 || b.revenue === peak) && (
                    <Text numberOfLines={1} style={[styles.barValue, { color: theme.textSecondary }]}>
                      {Math.round(b.revenue)}
                    </Text>
                  )}
                  <View
                    style={[
                      styles.bar,
                      { height, backgroundColor: theme.primary, opacity: dimmed ? 0.35 : 1 },
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      {/* Date labels: every few bars, so they never collide. */}
      <View style={styles.labelRow}>
        <View style={styles.axis} />
        <View style={styles.labels}>
          {buckets.map((b, i) => (
            <View key={b.key} style={styles.labelSlot}>
              {i % labelEvery === 0 && (
                <Text numberOfLines={1} style={[styles.labelText, { color: theme.textMuted }]}>
                  {b.label}
                </Text>
              )}
            </View>
          ))}
        </View>
      </View>

      <Text style={[styles.detail, { color: selected ? theme.textPrimary : theme.textMuted }]}>
        {selected
          ? `${selected.longLabel}: ${rand(selected.revenue)} · ${selected.orders} order(s) · ${selected.meals} meal(s)`
          : 'Tap a bar to see its figures.'}
      </Text>
    </View>
  );
};

// ── Revenue share by item ────────────────────────────────────────────────

// Categorical colours checked for colour-blind separation on light and dark surfaces.
// Others is a neutral grey so it never reads as a fourth dish.
const SHARE_COLORS = {
  light: ['#2a78d6', '#eb6834', '#1baf7a'],
  dark: ['#3987e5', '#d95926', '#199e70'],
  otherLight: '#b5b3ab',
  otherDark: '#6f6e69',
};

const PIE_SIZE = 148;
const PIE_HOLE = 84;

/** A slice from 12 o'clock clockwise to `angle` degrees, drawn from two clipped half discs. */
const Sector: React.FC<{ angle: number; color: string }> = ({ angle, color }) => {
  const r = PIE_SIZE / 2;
  const rightAngle = Math.min(angle, 180);
  const leftAngle = Math.max(angle - 180, 0);
  return (
    <>
      <View style={{ position: 'absolute', left: r, top: 0, width: r, height: PIE_SIZE, overflow: 'hidden' }}>
        <View
          style={{
            position: 'absolute',
            left: -r,
            top: 0,
            width: PIE_SIZE,
            height: PIE_SIZE,
            transform: [{ rotate: `${rightAngle}deg` }],
          }}
        >
          <View
            style={{
              width: r,
              height: PIE_SIZE,
              backgroundColor: color,
              borderTopLeftRadius: r,
              borderBottomLeftRadius: r,
            }}
          />
        </View>
      </View>
      {leftAngle > 0 && (
        <View style={{ position: 'absolute', left: 0, top: 0, width: r, height: PIE_SIZE, overflow: 'hidden' }}>
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: PIE_SIZE,
              height: PIE_SIZE,
              transform: [{ rotate: `${leftAngle}deg` }],
            }}
          >
            <View
              style={{
                position: 'absolute',
                left: r,
                top: 0,
                width: r,
                height: PIE_SIZE,
                backgroundColor: color,
                borderTopRightRadius: r,
                borderBottomRightRadius: r,
              }}
            />
          </View>
        </View>
      )}
    </>
  );
};

export const RevenueSharePie: React.FC<{ segments: ShareSegment[]; total: number }> = ({ segments, total }) => {
  const { theme, isDark } = useTheme();
  const palette = isDark ? SHARE_COLORS.dark : SHARE_COLORS.light;
  const otherColor = isDark ? SHARE_COLORS.otherDark : SHARE_COLORS.otherLight;

  if (segments.length === 0 || total <= 0) {
    return <Text style={[styles.empty, { color: theme.textMuted }]}>No item sales for these filters.</Text>;
  }

  let dishIndex = 0;
  let running = 0;
  const slices = segments.map((s) => {
    running += (s.revenue / total) * 360;
    return { ...s, color: s.isOther ? otherColor : palette[dishIndex++ % palette.length], endAngle: Math.min(running, 360) };
  });
  const r = PIE_SIZE / 2;

  return (
    <View style={styles.pieRow}>
      <View
        style={[styles.pie, { backgroundColor: slices[slices.length - 1].color }]}
        accessibilityRole="image"
        accessibilityLabel={slices.map((s) => `${s.label} ${s.pct.toFixed(0)} percent`).join(', ')}
      >
        {/* Each slice is painted from the top to where it ends, largest sweep first, so the
            smaller sweeps cover it and leave only its own arc showing. */}
        {slices
          .slice(0, -1)
          .reverse()
          .map((s) => (
            <Sector key={s.label} angle={s.endAngle} color={s.color} />
          ))}

        {/* A thin surface-coloured line between slices keeps neighbours apart. */}
        {slices.length > 1 &&
          slices.map((s) => (
            <View
              key={`gap-${s.label}`}
              pointerEvents="none"
              style={[styles.gapBox, { transform: [{ rotate: `${s.endAngle}deg` }] }]}
            >
              <View style={{ width: 2, height: r, backgroundColor: theme.surface }} />
            </View>
          ))}

        <View style={[styles.pieHole, { backgroundColor: theme.surface }]}>
          <Text style={[styles.pieHoleLabel, { color: theme.textSecondary }]}>Total</Text>
          <Text style={[styles.pieHoleValue, { color: theme.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
            {compactRand(total)}
          </Text>
        </View>
      </View>

      <View style={styles.legend}>
        {slices.map((s) => (
          <View key={s.label} style={styles.legendRow}>
            <View style={[styles.swatch, { backgroundColor: s.color }]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.legendName, { color: theme.textPrimary }]} numberOfLines={2}>
                {s.label}
              </Text>
              <Text style={[styles.legendValue, { color: theme.textSecondary }]}>
                {s.pct.toFixed(1)}% · {rand(s.revenue)}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  empty: { fontSize: 12, paddingVertical: 18, textAlign: 'center' },
  plotRow: { flexDirection: 'row', marginTop: 8 },
  axis: { width: 46, height: PLOT_HEIGHT, justifyContent: 'space-between', paddingRight: 6 },
  axisText: { fontSize: 9, textAlign: 'right', marginTop: -6 },
  plot: { flex: 1, height: PLOT_HEIGHT },
  gridLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  bars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  barSlot: { flex: 1, height: PLOT_HEIGHT, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '100%', maxWidth: 30, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barValue: { fontSize: 9, fontWeight: '700', width: 46, textAlign: 'center', marginBottom: 2 },
  labelRow: { flexDirection: 'row', height: 14 },
  labels: { flex: 1, flexDirection: 'row', gap: 2 },
  labelSlot: { flex: 1, alignItems: 'center' },
  labelText: { fontSize: 9, width: 46, textAlign: 'center' },
  detail: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  pieRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8, flexWrap: 'wrap' },
  pie: {
    width: PIE_SIZE,
    height: PIE_SIZE,
    borderRadius: PIE_SIZE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gapBox: { position: 'absolute', left: 0, top: 0, width: PIE_SIZE, height: PIE_SIZE, alignItems: 'center' },
  pieHole: {
    width: PIE_HOLE,
    height: PIE_HOLE,
    borderRadius: PIE_HOLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  pieHoleLabel: { fontSize: 10, fontWeight: '600' },
  pieHoleValue: { fontSize: 15, fontWeight: '800' },
  legend: { flex: 1, minWidth: 150, gap: 10 },
  legendRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  swatch: { width: 12, height: 12, borderRadius: 3, marginTop: 2 },
  legendName: { fontSize: 12, fontWeight: '700' },
  legendValue: { fontSize: 11, marginTop: 1 },
});
