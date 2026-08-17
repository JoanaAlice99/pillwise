import { useState, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { requestCalendarPermissionsAsync, createEventInCalendarAsync } from 'expo-calendar/legacy';
import { useTheme } from '../utils/theme';
import { useAlert } from '../utils/alertContext';
import { getMedication, getDoseCountSince, getTotalPillsTaken, getRecentDosesSince, purgeOldDoseLogs, deleteDoseLog, logDose, deleteMedication, saveMedication, getLastDoseTimestamp } from '../utils/database';
import { DateFormatter } from '../utils/dateFormatter';
import { formatInterval, getSupplyInfo } from '../utils/calculations';
import { Medication } from '../models/Medication';
import StockBar from '../components/StockBar';

type RootStackParamList = {
  MedicationDetail: { id: number };
  EditMedication: { id: number };
};

type Props = NativeStackScreenProps<RootStackParamList, 'MedicationDetail'>;

export default function MedicationDetailScreen({ route, navigation }: Props) {
  const { colors, fonts } = useTheme();
  const { showAlert } = useAlert();
  const { id } = route.params;
  const [med, setMed] = useState<Medication | null>(null);
  const [todayTaken, setTodayTaken] = useState(0);
  const [totalTaken, setTotalTaken] = useState(0);
  const [doseLogs, setDoseLogs] = useState<any[]>([]);
  const [lastDoseTs, setLastDoseTs] = useState<string | null>(null);

  const load = useCallback(async () => {
    await purgeOldDoseLogs();
    const m = await getMedication(id);
    setMed(m);
    if (m) {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      d.setHours(0, 0, 0, 0);
      const yesterdayStart = d.toISOString();
      setTodayTaken(m.periodStart ? await getDoseCountSince(id, m.periodStart) : 0);
      setTotalTaken(await getTotalPillsTaken(id));
      setDoseLogs(await getRecentDosesSince(id, yesterdayStart, 50));
      setLastDoseTs(await getLastDoseTimestamp(id));
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const handleTake = async () => {
    if (!med) return;
    if (med.totalPills <= 0) { showAlert({ title: 'Out of Stock', message: 'No pills left to take.' }); return; }

    const ps = med.periodStart;
    const ref = ps || med.createdAt;
    const count = ref ? await getDoseCountSince(id, ref) : 0;
    const intakesPer = med.intakesPerInterval;
    const perIntake = med.perIntakeDosage;
    const elapsed = Date.now() - new Date(ref).getTime();
    const intervalMs = med.dosageIntervalDays * 86400000;
    const fullIntervals = Math.max(0, Math.floor(elapsed / intervalMs));
    const expected = fullIntervals * intakesPer;
    const overdue = Math.max(0, expected - count);
    const periodEndedCheck = ps ? Date.now() >= new Date(ps).getTime() + intervalMs : true;
    const extraIntakes = Math.max(0, count - expected);
    const doneState = periodEndedCheck ? extraIntakes >= intakesPer : count >= intakesPer;

    if (doneState) {
      showAlert({
        title: 'Reset Dose Counter',
        message: 'You already took all doses for this period. Reset to take a new dose before the interval ends?',
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Reset', onPress: async () => {
            await saveMedication(new Medication({ ...med, periodStart: new Date().toISOString() }));
            load();
          }},
        ],
      });
      return;
    }

    if (overdue > 0) {
      showAlert({
        title: 'Overdue',
        message: `You have ${overdue} dose${overdue > 1 ? 's' : ''} overdue from last period.\n\nDo not take a double dose to make up for last day(s). Skip and take today's scheduled dose normally, and contact your doctor or pharmacist for safe guidance.`,
        buttons: [
          { text: 'Skip', style: 'cancel', onPress: async () => {
            await saveMedication(new Medication({ ...med, periodStart: new Date().toISOString() }));
            load();
          }},
        ],
      });
      return;
    }

    let e = med.extraPills - perIntake;
    let b = med.boxCount;
    if (e < 0 && b > 0) { b--; e = med.pillsPerBox - perIntake; }
    if (e < 0) e = 0;
    e = Math.round(e * 1e4) / 1e4;
    const newPs = !ps ? new Date().toISOString() : ps;
    await saveMedication(new Medication({ ...med, boxCount: b, extraPills: e, periodStart: newPs }));
    await logDose(id);
    load();
  };

  const handleDeleteLog = (logId: number) => {
    showAlert({ title: 'Remove Dose', message: 'Undo this dose?', buttons: [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        await deleteDoseLog(logId);
        if (med) {
          await saveMedication(new Medication({ ...med, extraPills: med.extraPills + med.perIntakeDosage }));
        }
        load();
      } },
    ] });
  };

  const handleDelete = () => {
    showAlert({ title: 'Delete Medication', message: 'This will permanently delete this medication and all dose history.', buttons: [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await deleteMedication(id); navigation.goBack(); } },
    ] });
  };

  const restockBox = async (delta: number) => {
    if (!med) return;
    const next = med.boxCount + delta;
    if (next < 0) return;
    await saveMedication(new Medication({ ...med, boxCount: next }));
    load();
  };

  const restockPills = async (delta: number) => {
    if (!med) return;
    const next = med.extraPills + delta;
    if (next < 0) return;
    await saveMedication(new Medication({ ...med, extraPills: next }));
    load();
  };

  const handleAddToCalendar = async () => {
    try {
      if (!med) return;
      if (med.totalPills <= 0) { showAlert({ title: 'No Supply', message: 'This medication is already out of stock.' }); return; }

      const { date: depDate } = getSupplyInfo(med.totalPills, med.effectiveDailyDosage, anchor);

      const { status } = await requestCalendarPermissionsAsync();
      if (status !== 'granted') {
        showAlert({ title: 'Permission Denied', message: 'Calendar access is needed to add events.' });
        return;
      }

      await createEventInCalendarAsync({
        title: `${med.name} runs out`,
        startDate: depDate,
        endDate: depDate,
        allDay: true,
        notes: `Your ${med.name} supply is estimated to end today. If you don't fail any dosage.`,
      });
    } catch (e: any) {
      showAlert({ title: 'Calendar Error', message: e?.message || 'Could not open calendar.' });
    }
  };

  if (!med) return null;

  const ps = med.periodStart;
  const intervalMs = med.dosageIntervalDays * 86400000;
  const ref = ps || med.createdAt;
  const elapsed = Date.now() - new Date(ref).getTime();
  const fullIntervals = Math.max(0, Math.floor(elapsed / intervalMs));
  const expected = fullIntervals * med.intakesPerInterval;
  const overdueCount = Math.max(0, expected - todayTaken);
  const periodEnded = ps ? Date.now() >= new Date(ps).getTime() + intervalMs : true;
  const extraIntakes = Math.max(0, todayTaken - expected);
  const done = periodEnded ? extraIntakes >= med.intakesPerInterval : todayTaken >= med.intakesPerInterval;
  const nextTakeTs = ps ? new Date(ps).getTime() + intervalMs : Date.now() + intervalMs;
  const anchor = done && nextTakeTs > Date.now() ? nextTakeTs : Date.now();
  const effPills = Math.max(med.totalPills, 0);
  const effDaily = med.effectiveDailyDosage;
  const fullDays = effDaily > 0 ? Math.floor(effPills / effDaily) : effPills;
  const ended = effPills <= 0;
  const { days, hours, date: supplyDate } = getSupplyInfo(effPills, effDaily, anchor);
  const supplyText = ended ? 'ended' : effDaily <= 0 ? 'ends today' : hours < 24 ? (hours === 0 ? `${effPills} pill${effPills > 1 ? 's' : ''} left` : `ends in ${hours} hour${hours !== 1 ? 's' : ''}`) : DateFormatter.formatSupply(days);
  const depletionDateText = ended ? null : supplyDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const pct = med.lowStockThresholdDays > 0 ? Math.min(fullDays / med.lowStockThresholdDays, 1) : 1;
  const remaining = done ? 0 : Math.round(Math.max(0, med.dailyDosage - extraIntakes * med.perIntakeDosage) * 100) / 100;
  const canTake = effPills > 0 && !done;
  const dateOpts: Intl.DateTimeFormatOptions = med.dosageIntervalDays >= 365 ? { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
  const nextDoseText = ended ? '' : canTake ? 'Now' : (() => {
    const pd = ps ? new Date(new Date(ps).getTime() + med.dosageIntervalDays * 86400000) : new Date(Date.now() + med.dosageIntervalDays * 86400000);
    return `${pd.toLocaleDateString(undefined, dateOpts)}`;
  })();

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.bg }]} contentContainerStyle={{ padding: 16, paddingBottom: 75 }}>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.medHeader}>
          <View style={[styles.medIcon, { backgroundColor: ended ? 'rgba(239,83,80,0.15)' : `${colors.primary}18` }]}>
            <Ionicons name={ended ? 'close' : 'medkit-outline'} size={28} color={ended ? '#EF5350' : colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.medName, { color: colors.textPrimary, fontSize: fonts['3xl'] }]}>{med.name}</Text>
            <Text style={[styles.medStrength, { color: colors.textSecondary, fontSize: fonts.base }]}>{med.milligramStrength}{med.strengthUnit || 'mg'} {med.medicationType}</Text>
          </View>
        </View>

        <View style={styles.actionRow}>
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: ended ? 'rgba(239,83,80,0.15)' : overdueCount > 0 ? 'rgba(255,167,38,0.15)' : canTake ? `${colors.primary}18` : 'rgba(76,175,80,0.15)' }]} onPress={handleTake}>
            <Ionicons name={ended ? 'close' : overdueCount > 0 ? 'alert-circle' : done ? 'checkmark-circle' : 'add-circle'} size={20} color={ended ? '#EF5350' : overdueCount > 0 ? '#FFA726' : canTake ? colors.primary : '#4CAF50'} />
            <Text style={{ color: ended ? '#EF5350' : overdueCount > 0 ? '#FFA726' : canTake ? colors.primary : '#4CAF50', fontSize: fonts.base, fontWeight: '600' }}>{ended ? 'Out' : done ? 'Done (Reset?)' : overdueCount > 0 ? `Overdue (${overdueCount})` : `Take (${remaining} left)`}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: `${colors.accent}18` }]} onPress={handleAddToCalendar}>
            <Ionicons name="calendar-outline" size={20} color={colors.accent} />
            <Text style={{ color: colors.accent, fontSize: fonts.base, fontWeight: '600' }}>Calendar</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Supply Status</Text>
        <StockBar pct={pct} ended={ended} color={ended ? '#EF5350' : '#4CAF50'} />
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Status</Text>
          <Text style={[styles.detailValue, { color: ended ? '#EF5350' : '#4CAF50', fontSize: fonts.base }]}>{ended ? 'Ended' : fullDays <= med.lowStockThresholdDays ? 'Low Stock' : 'In Stock'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Total Units</Text>
          <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{effPills}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Daily Dosage</Text>
          <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{med.dailyDosage} unit{med.dailyDosage !== 1 ? 's' : ''} {formatInterval(med.dosageIntervalDays)}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Doses per Interval</Text>
          <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{med.intakesPerInterval} × {med.perIntakeDosage} unit{med.perIntakeDosage !== 1 ? 's' : ''} each</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Supply Left</Text>
          <Text style={[styles.detailValue, { color: ended ? '#EF5350' : colors.textPrimary, fontSize: fonts.base }]}>{supplyText}</Text>
        </View>
        {depletionDateText && (
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Depletion Date</Text>
            <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{depletionDateText}</Text>
          </View>
        )}
        {!ended && (
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Next Dose</Text>
            <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{nextDoseText}</Text>
          </View>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Stock Details</Text>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Units per Box</Text>
          <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{med.pillsPerBox}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Boxes</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity onPress={() => restockBox(-1)} style={[styles.restockBtn, { backgroundColor: 'rgba(239,83,80,0.12)' }]}><Ionicons name="remove" size={16} color="#EF5350" /></TouchableOpacity>
            <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{med.boxCount}</Text>
            <TouchableOpacity onPress={() => restockBox(1)} style={[styles.restockBtn, { backgroundColor: 'rgba(76,175,80,0.12)' }]}><Ionicons name="add" size={16} color="#4CAF50" /></TouchableOpacity>
          </View>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Extra Units</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity onPress={() => restockPills(-1)} style={[styles.restockBtn, { backgroundColor: 'rgba(239,83,80,0.12)' }]}><Ionicons name="remove" size={16} color="#EF5350" /></TouchableOpacity>
            <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{med.extraPills || 0}</Text>
            <TouchableOpacity onPress={() => restockPills(1)} style={[styles.restockBtn, { backgroundColor: 'rgba(76,175,80,0.12)' }]}><Ionicons name="add" size={16} color="#4CAF50" /></TouchableOpacity>
          </View>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>Low Stock Threshold</Text>
          <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{med.lowStockThresholdDays} days</Text>
        </View>
      </View>

      {med.notes ? (
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Notes</Text>
          <Text style={[styles.notesText, { color: colors.textSecondary, fontSize: fonts.base }]}>{med.notes}</Text>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.logHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Dose History</Text>
          <Text style={[styles.logCount, { color: colors.textSecondary, fontSize: fonts.sm }]}>{periodEnded ? 'Last period' : 'This period'}: {todayTaken}/{med.intakesPerInterval} taken</Text>
        </View>
        {doseLogs.length === 0 ? (
          <Text style={{ color: colors.textSecondary, fontSize: fonts.base, fontStyle: 'italic' }}>No doses logged yet.</Text>
        ) : doseLogs.slice(0, 10).map(log => (
          <View key={log.id} style={styles.logRow}>
            <Ionicons name="checkmark-circle" size={16} color="#4CAF50" />
            <Text style={{ color: colors.textPrimary, fontSize: fonts.base, flex: 1 }}>{DateFormatter.timeAgo(log.timestamp)}</Text>
            <TouchableOpacity onPress={() => handleDeleteLog(log.id)}>
              <Ionicons name="close-circle-outline" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={[styles.editBtn, { backgroundColor: `${colors.primary}18` }]} onPress={() => navigation.navigate('EditMedication', { id: med.id })}>
          <Ionicons name="create-outline" size={18} color={colors.primary} />
          <Text style={{ color: colors.primary, fontSize: fonts.base, fontWeight: '600' }}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.deleteBtn, { backgroundColor: 'rgba(239,83,80,0.12)' }]} onPress={handleDelete}>
          <Ionicons name="trash-outline" size={18} color="#EF5350" />
          <Text style={{ color: '#EF5350', fontSize: fonts.base, fontWeight: '600' }}>Delete</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  card: { borderRadius: 16, padding: 16, marginBottom: 12 },
  medHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  medIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  medName: { fontWeight: '700' },
  medStrength: { marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 12 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, flex: 1, justifyContent: 'center' },
  sectionTitle: { fontWeight: '600', marginBottom: 12 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E7EB' },
  detailLabel: {},
  detailValue: { fontWeight: '500', textAlign: 'right', maxWidth: '60%' },
  notesText: { lineHeight: 20 },
  logHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  logCount: {},
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E7EB' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 4 },
  restockBtn: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  editBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, borderRadius: 12 },
  deleteBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, borderRadius: 12 },
});
