import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../utils/theme';
import { DateFormatter } from '../utils/dateFormatter';
import { Medication } from '../models/Medication';
import { formatInterval } from '../utils/calculations';
import StockBar from './StockBar';

function getStockColor(pct: number): string {
  if (pct <= 0.2) return '#EF5350';
  if (pct <= 0.5) return '#FFA726';
  if (pct <= 0.8) return '#26A69A';
  return '#4CAF50';
}

function getStockLabel(pct: number): string {
  if (pct <= 0.2) return 'Critical';
  if (pct <= 0.5) return 'Low Stock';
  if (pct <= 0.8) return 'Moderate';
  return 'Healthy';
}

interface MedicationCardProps {
  med: Medication;
  todayTaken: number;
  totalTaken: number;
  lastDoseTs: string | null;
  onPress: () => void;
  onTake: () => void;
}

export default function MedicationCard({ med, todayTaken, totalTaken, lastDoseTs, onPress, onTake }: MedicationCardProps) {
  const { colors, fonts } = useTheme();
  const effPills = Math.max(med.totalPills, 0);
  const effDaily = med.effectiveDailyDosage;
  const fullDays = effDaily > 0 ? Math.floor(effPills / effDaily) : effPills;
  const ended = effPills <= 0;
  const supplyDays = effDaily > 0 && effPills > 0 ? Math.max(0, Math.ceil(effPills / effDaily) - 1) : 0;
  const supplyText = ended ? 'ended' : supplyDays === 0 && effPills < effDaily ? `${effPills} unit${effPills > 1 ? 's' : ''} left` : supplyDays === 0 ? 'ends today' : DateFormatter.formatSupply(supplyDays);
  const depletionText = ended ? '' : (() => { const d = new Date(); d.setDate(d.getDate() + supplyDays); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' as const }); })();
  const effLow = fullDays <= med.lowStockThresholdDays;
  const pct = med.lowStockThresholdDays > 0 ? Math.min(fullDays / med.lowStockThresholdDays, 1) : 1;
  const color = ended ? '#EF5350' : getStockColor(pct);
  const ps = med.periodStart;
  const ref = ps || med.createdAt;
  const elapsed = Date.now() - new Date(ref).getTime();
  const fullIntervals = Math.max(0, Math.floor(elapsed / (med.dosageIntervalDays * 86400000)));
  const expected = fullIntervals * med.intakesPerInterval;
  const overdueCount = Math.max(0, expected - todayTaken);
  const periodEnded = ps ? Date.now() >= new Date(ps).getTime() + med.dosageIntervalDays * 86400000 : true;
  const extraIntakes = Math.max(0, todayTaken - expected);
  const done = periodEnded ? extraIntakes >= med.intakesPerInterval : todayTaken >= med.intakesPerInterval;
  const remaining = done ? 0 : Math.round(Math.max(0, med.dailyDosage - extraIntakes * med.perIntakeDosage) * 100) / 100;

  return (
    <TouchableOpacity style={[styles.card, { backgroundColor: colors.surface }]} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.header}>
        <View style={[styles.icon, { backgroundColor: ended ? 'rgba(239,83,80,0.15)' : effLow ? 'rgba(239,83,80,0.1)' : `${colors.primary}18` }]}>
          <Ionicons name={ended ? 'close' : 'medkit-outline'} size={22} color={ended || effLow ? '#EF5350' : colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: colors.textPrimary, fontSize: fonts.xl }]}>{med.name}</Text>
          <Text style={[styles.strength, { color: colors.textSecondary, fontSize: fonts.sm }]}>{med.milligramStrength}{med.strengthUnit || 'mg'} {med.medicationType}</Text>
        </View>
        {!ended && (
          <TouchableOpacity
            style={[styles.takeBtn, { backgroundColor: overdueCount > 0 ? 'rgba(255,167,38,0.15)' : done ? 'rgba(76,175,80,0.15)' : `${colors.primary}18` }]}
            onPress={onTake}
          >
            <Ionicons name={overdueCount > 0 ? 'alert-circle' : done ? 'checkmark-circle' : 'add'} size={18} color={overdueCount > 0 ? '#FFA726' : done ? '#4CAF50' : colors.primary} />
            <Text style={[styles.takeLabel, { color: overdueCount > 0 ? '#FFA726' : done ? '#4CAF50' : colors.primary, fontSize: fonts.sm }]}>
              {done ? 'Done (Reset?)' : overdueCount > 0 ? `Overdue (${overdueCount})` : `Take (${remaining} left)`}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {ended && (
        <Text style={{ fontSize: fonts.sm, color: '#EF5350', fontWeight: '600', marginBottom: 4 }}>
          <Ionicons name="alert-circle" size={14} color="#EF5350" /> Out of stock · Restock needed
        </Text>
      )}

      <View style={styles.chips}>
        <View style={styles.chip}>
          <Ionicons name="cube-outline" size={14} color={colors.textSecondary} />
          <Text style={[styles.chipText, { color: colors.textSecondary, fontSize: fonts.xs }]}>
            {med.boxCount} box{med.boxCount !== 1 ? 'es' : ''}{med.extraPills ? ` + ${med.extraPills}u` : ''}
          </Text>
        </View>
        <View style={styles.chip}>
          <Ionicons name="layers-outline" size={14} color={colors.textSecondary} />
          <Text style={[styles.chipText, { color: colors.textSecondary, fontSize: fonts.xs }]}>{med.pillsPerBox}/box</Text>
        </View>
        {med.dosageIntervalDays > 0 && (
          <View style={styles.chip}>
            <Ionicons name="repeat-outline" size={14} color={colors.textSecondary} />
            <Text style={[styles.chipText, { color: colors.textSecondary, fontSize: fonts.xs }]}>{formatInterval(med.dosageIntervalDays)}</Text>
          </View>
        )}
        <View style={[styles.chip, effLow && { borderColor: '#FFA726' }]}>
          <Ionicons name="time-outline" size={14} color={effLow ? '#FFA726' : colors.textSecondary} />
          <Text style={[styles.chipText, { color: effLow ? '#FFA726' : colors.textSecondary, fontSize: fonts.xs }]}>
            {supplyText}{!ended && supplyDays >= 0 ? ` \u00B7 ${depletionText}` : ''}
          </Text>
        </View>
      </View>

      <StockBar pct={pct} ended={ended} color={color} />

      <View style={styles.footer}>
        <Text style={{ fontSize: fonts.xs, color, flex: 1 }}>
          {ended ? 'Ended' : `${getStockLabel(pct)}`}
        </Text>
        <Text style={{ fontSize: fonts.xs, color }}>{supplyText}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 16, marginHorizontal: 16, marginBottom: 12, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 3 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  name: { fontWeight: '600' },
  strength: { marginTop: 1 },
  takeBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, gap: 4 },
  takeLabel: { fontWeight: '600' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: 'transparent' },
  chipText: {},
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
});
