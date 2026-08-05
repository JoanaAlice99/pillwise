import { useState, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../utils/theme';
import { useAlert } from '../utils/alertContext';
import { getAllMedications, getDoseCountSince, getTotalPillsTaken, logDose, getUserProfile, saveMedication, getLastDoseTimestamp, purgeOldDoseLogs } from '../utils/database';
import { StockCalculator } from '../utils/calculations';
import { Medication } from '../models/Medication';
import MedicationCard from '../components/MedicationCard';
import FilterBar from '../components/FilterBar';

type FilterKey = 'all' | 'instock' | 'low' | 'out' | 'pending';

type RootStackParamList = {
  MedicationDetail: { id: number };
  AddMedication: { id?: number };
  };

function getDoseState(med: Medication, count: number, now: number = Date.now()) {
  const intakesPer = med.intakesPerInterval;
  const intervalMs = med.dosageIntervalDays * 86400000;
  const ref = med.periodStart || med.createdAt;
  const elapsed = ref ? now - new Date(ref).getTime() : 0;
  const fullIntervals = Math.max(0, Math.floor(elapsed / intervalMs));
  const expected = fullIntervals * intakesPer;
  const overdue = Math.max(0, expected - count);
  const periodEndedCheck = med.periodStart ? now >= new Date(med.periodStart).getTime() + intervalMs : true;
  const extraIntakes = Math.max(0, count - expected);
  const doneState = periodEndedCheck ? extraIntakes >= intakesPer : count >= intakesPer;
  return { intakesPer, expected, overdue, extraIntakes, periodEndedCheck, doneState };
}

export default function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, fonts } = useTheme();
  const { showAlert } = useAlert();
  const [medications, setMedications] = useState<Medication[]>([]);
  const [todayCounts, setTodayCounts] = useState<Record<number, number>>({});
  const [totalCounts, setTotalCounts] = useState<Record<number, number>>({});
  const [lastDoseTs, setLastDoseTs] = useState<Record<number, string | null>>({});
  const [profile, setProfile] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('all');

  const loadData = useCallback(async () => {
    await purgeOldDoseLogs();
    const meds = await getAllMedications();
    const p = await getUserProfile();
    setMedications(meds);
    setProfile(p);

    const tc: Record<number, number> = {};
    const ttc: Record<number, number> = {};
    const ldt: Record<number, string | null> = {};
    await Promise.all(meds.map(async (m) => {
      tc[m.id] = m.periodStart ? await getDoseCountSince(m.id, m.periodStart) : 0;
      ttc[m.id] = await getTotalPillsTaken(m.id);
      ldt[m.id] = await getLastDoseTimestamp(m.id);
    }));
    setTodayCounts(tc);
    setTotalCounts(ttc);
    setLastDoseTs(ldt);
  }, []);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleTake = async (id: number) => {
    const med = medications.find(m => m.id === id);
    if (!med) return;
    if (med.totalPills <= 0) { showAlert({ title: 'Out of Stock', message: 'No pills left to take.' }); return; }

    const ref = med.periodStart || med.createdAt;
    const count = ref ? await getDoseCountSince(id, ref) : 0;
    const perIntake = med.perIntakeDosage;
    const { overdue, doneState } = getDoseState(med, count);

    if (doneState) {
      showAlert({
        title: 'Reset Dose Counter',
        message: 'You already took all doses for this period. Reset to take a new dose before the interval ends?',
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Reset', onPress: async () => {
            await saveMedication(new Medication({ ...med, periodStart: new Date().toISOString() }));
            loadData();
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
            loadData();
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
    const newPs = !med.periodStart ? new Date().toISOString() : med.periodStart;
    await saveMedication(new Medication({ ...med, boxCount: b, extraPills: e, periodStart: newPs }));
    await logDose(id);
    loadData();
  };

  const firstName = profile?.firstName?.trim() || '';
  const lastNameParts = (profile?.lastName || '').trim().split(/\s+/).filter(Boolean);
  const lastNameShort = lastNameParts.length > 0 ? lastNameParts[lastNameParts.length - 1] : '';
  const userName = (firstName || lastNameShort) ? `${firstName} ${lastNameShort}`.trim() : 'User';

  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Good Night' : hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : hour < 21 ? 'Good Evening' : 'Good Night';
  const greetingIcon = hour < 5 || hour >= 21 ? 'moon' : hour < 12 ? 'sunny' : 'partly-sunny';

  const lowStockMeds = medications.filter(m => m.totalPills > 0 && StockCalculator.isLowStock(m));
  const outOfStockMeds = medications.filter(m => m.totalPills <= 0);
  const inStockMeds = medications.filter(m => m.totalPills > 0);
  const filteredMeds = medications.filter(m => {
    if (filter === 'all') return true;
    const effPills = Math.max(m.totalPills, 0);
    const effDaily = m.effectiveDailyDosage;
    const effDays = effDaily > 0 ? Math.floor(effPills / effDaily) : effPills;
    const effLow = effDays <= m.lowStockThresholdDays;
    const taken = todayCounts[m.id] || 0;
    switch (filter) {
      case 'instock': return effPills > 0;
      case 'low': return effLow && effPills > 0;
      case 'out': return effPills <= 0;
      case 'pending': {
        const st = getDoseState(m, taken);
        return !st.doneState && effPills > 0;
      }
      default: return true;
    }
  });

  const fab = (
    <TouchableOpacity style={[styles.fab, { backgroundColor: colors.primary }]} onPress={() => navigation.navigate('AddMedication', {})} activeOpacity={0.8}>
      <Ionicons name="add" size={28} color="#fff" />
    </TouchableOpacity>
  );

  if (medications.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <ScrollView contentContainerStyle={{ flex: 1, paddingTop: 20 }}>
          <View style={[styles.welcomeCard, { backgroundColor: colors.surface }]}>
            <View style={[styles.welcomeIcon, { backgroundColor: `${colors.primary}18` }]}>
              <Ionicons name={greetingIcon} size={24} color={colors.primary} />
            </View>
            <View>
              <Text style={[styles.welcomeGreeting, { color: colors.textSecondary, fontSize: fonts.base }]}>{greeting}</Text>
              <Text style={[styles.welcomeName, { color: colors.primary, fontSize: fonts['3xl'] }]}>{userName}</Text>
            </View>
          </View>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <View style={[styles.emptyIcon, { backgroundColor: `${colors.primary}12` }]}>
              <Ionicons name="medkit-outline" size={48} color={`${colors.primary}60`} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary, fontSize: fonts['3xl'] }]}>No Medications Yet</Text>
            <Text style={[styles.emptyDesc, { color: colors.textSecondary, fontSize: fonts.md }]}>Add your first medication to start tracking your inventory.</Text>
          </View>
        </ScrollView>
        {fab}
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: 20, paddingBottom: 80 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        <View style={[styles.welcomeCard, { backgroundColor: colors.surface }]}>
          <View style={[styles.welcomeIcon, { backgroundColor: `${colors.primary}18` }]}>
            <Ionicons name={greetingIcon} size={24} color={colors.primary} />
          </View>
          <View>
            <Text style={[styles.welcomeGreeting, { color: colors.textSecondary, fontSize: fonts.base }]}>{greeting}</Text>
            <Text style={[styles.welcomeName, { color: colors.primary, fontSize: fonts['3xl'] }]}>{userName}</Text>
          </View>
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statRow}>
            <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
              <View style={[styles.statIcon, { backgroundColor: `${colors.primary}18` }]}>
                <Ionicons name="medkit-outline" size={20} color={colors.primary} />
              </View>
              <Text style={[styles.statValue, { color: colors.primary, fontSize: fonts['2xl'] }]}>{medications.length}</Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary, fontSize: fonts.xs }]}>Total Medications</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
              <View style={[styles.statIcon, { backgroundColor: inStockMeds.length > 0 ? '#4CAF5018' : '#EF535018' }]}>
                <Ionicons name={inStockMeds.length > 0 ? 'checkmark-circle-outline' : 'warning-outline'} size={20} color={inStockMeds.length > 0 ? '#4CAF50' : '#EF5350'} />
              </View>
              <Text style={[styles.statValue, { color: inStockMeds.length > 0 ? '#4CAF50' : '#EF5350', fontSize: fonts['2xl'] }]}>{inStockMeds.length}</Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary, fontSize: fonts.xs }]}>In Stock</Text>
            </View>
          </View>
          <View style={styles.statRow}>
            <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
              <View style={[styles.statIcon, { backgroundColor: lowStockMeds.length > 0 ? '#FFA72618' : '#4CAF5018' }]}>
                <Ionicons name={lowStockMeds.length > 0 ? 'warning-outline' : 'checkmark-circle-outline'} size={20} color={lowStockMeds.length > 0 ? '#FFA726' : '#4CAF50'} />
              </View>
              <Text style={[styles.statValue, { color: lowStockMeds.length > 0 ? '#FFA726' : '#4CAF50', fontSize: fonts['2xl'] }]}>{lowStockMeds.length}</Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary, fontSize: fonts.xs }]}>Low Stock</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
              <View style={[styles.statIcon, { backgroundColor: outOfStockMeds.length > 0 ? '#EF535018' : '#4CAF5018' }]}>
                <Ionicons name={outOfStockMeds.length > 0 ? 'warning-outline' : 'checkmark-circle-outline'} size={20} color={outOfStockMeds.length > 0 ? '#EF5350' : '#4CAF50'} />
              </View>
              <Text style={[styles.statValue, { color: outOfStockMeds.length > 0 ? '#EF5350' : '#4CAF50', fontSize: fonts['2xl'] }]}>{outOfStockMeds.length}</Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary, fontSize: fonts.xs }]}>Out of Stock</Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>All Medications</Text>
          <Text style={[styles.sectionCount, { color: colors.textSecondary, fontSize: fonts.base }]}>{medications.length} items</Text>
        </View>

        <FilterBar current={filter} onSelect={setFilter} />

        {filteredMeds.map(med => (
          <MedicationCard
            key={med.id}
            med={med}
            todayTaken={todayCounts[med.id] || 0}
            totalTaken={totalCounts[med.id] || 0}
            lastDoseTs={lastDoseTs[med.id] || null}
            onPress={() => navigation.navigate('MedicationDetail', { id: med.id })}
            onTake={() => handleTake(med.id)}
          />
        ))}
      </ScrollView>
      {fab}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  welcomeCard: { flexDirection: 'row', alignItems: 'center', gap: 16, margin: 16, padding: 20, borderRadius: 16, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 3 },
  welcomeIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  welcomeGreeting: {},
  welcomeName: { fontWeight: '700' },
  statsGrid: { gap: 12, marginBottom: 8, marginHorizontal: 16 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statCard: { width: '48%', padding: 16, borderRadius: 16, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  statIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  statValue: { fontWeight: '700' },
  statLabel: { marginTop: 2 },
  warningBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 12, padding: 12, borderRadius: 10, backgroundColor: 'rgba(255,167,38,0.12)' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  sectionTitle: { fontWeight: '600' },
  sectionCount: {},
  emptyIcon: { width: 100, height: 100, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  emptyTitle: { fontWeight: '600', marginBottom: 8 },
  emptyDesc: { textAlign: 'center', maxWidth: 300 },
  fab: { position: 'absolute', right: 24, bottom: 24, width: 62, height: 62, borderRadius: 50, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.2, shadowRadius: 6 },
});
