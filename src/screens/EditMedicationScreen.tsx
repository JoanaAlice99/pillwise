import { useEffect, useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { useTheme } from '../utils/theme';
import { useAlert } from '../utils/alertContext';
import { getMedication, saveMedication } from '../utils/database';
import { Medication } from '../models/Medication';

type RootStackParamList = {
  EditMedication: { id: number };
};

type Props = NativeStackScreenProps<RootStackParamList, 'EditMedication'>;

const UNIT_MULTIPLIER = { hour: 1/24, day: 1, week: 7, month: 30, year: 365 };
const UNIT_LABELS: Record<string, string> = { hour: 'Hour(s)', day: 'Day(s)', week: 'Week(s)', month: 'Month(s)', year: 'Year(s)' };

export default function EditMedicationScreen({ route, navigation }: Props) {
  const { colors, fonts } = useTheme();
  const { showAlert } = useAlert();
  const { id } = route.params;

  const [name, setName] = useState('');
  const [medicationType, setMedicationType] = useState('');
  const [milligramStrength, setMilligramStrength] = useState('');
  const [strengthUnit, setStrengthUnit] = useState('mg');
  const [customUnit, setCustomUnit] = useState('');
  const [pillsPerBox, setPillsPerBox] = useState('');
  const [boxCount, setBoxCount] = useState('');
  const [extraPills, setExtraPills] = useState('0');
  const [dailyDosage, setDailyDosage] = useState('');
  const [dosesPerInterval, setDosesPerInterval] = useState('1');
  const [intervalValue, setIntervalValue] = useState('1');
  const [intervalUnit, setIntervalUnit] = useState<'hour' | 'day' | 'week' | 'month' | 'year'>('day');
  const [intervalPreset, setIntervalPreset] = useState<'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'>('daily');
  const [lowStockThresholdDays, setLowStockThresholdDays] = useState('30');
  const [notes, setNotes] = useState('');
  const [periodStart, setPeriodStart] = useState<string | null>(null);
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);

  useEffect(() => {
    loadMedication();
  }, [id]);

  const loadMedication = async () => {
    const med = await getMedication(id);
    if (med) {
      setName(med.name);
      setMedicationType(med.medicationType || '');
      setMilligramStrength(String(med.milligramStrength || ''));
      const su = med.strengthUnit || 'mg';
      setStrengthUnit(su === 'mg' ? 'mg' : 'custom');
      setCustomUnit(su !== 'mg' ? su : '');
      setPillsPerBox(String(med.pillsPerBox || ''));
      setBoxCount(String(med.boxCount || ''));
      setExtraPills(String(med.extraPills || '0'));
      setDailyDosage(String(med.dailyDosage / med.intakesPerInterval));
      setDosesPerInterval(String(med.dosesPerInterval || '1'));
      setLowStockThresholdDays(String(med.lowStockThresholdDays || '30'));
      setNotes(med.notes || '');
      setPeriodStart(med.periodStart);
      const d = med.dosageIntervalDays || 1;
      if (d === 1) { setIntervalPreset('daily'); }
      else if (d === 7) { setIntervalPreset('weekly'); setIntervalUnit('week'); }
      else if (d === 30) { setIntervalPreset('monthly'); setIntervalUnit('month'); }
      else if (d === 365) { setIntervalPreset('yearly'); setIntervalUnit('year'); }
      else {
        setIntervalPreset('custom');
        if (d >= 365 && d % 365 === 0) { setIntervalValue(String(d / 365)); setIntervalUnit('year'); }
        else if (d >= 30 && d % 30 === 0) { setIntervalValue(String(d / 30)); setIntervalUnit('month'); }
        else if (d >= 7 && d % 7 === 0) { setIntervalValue(String(d / 7)); setIntervalUnit('week'); }
        else { setIntervalValue(String(d)); setIntervalUnit('day'); }
      }
    }
  };

  const save = async () => {
    const trimmedName = name.trim().replace(/\s+/g, ' ');
    if (!trimmedName) {
      showAlert({ title: 'Required', message: 'Medication name is required.' });
      return;
    }
    const pillBox = parseInt(pillsPerBox, 10) || 0;
    const boxCnt = parseInt(boxCount, 10) || 0;
    const loose = parseFloat(extraPills) || 0;
    if (boxCnt > 0 && pillBox === 0) {
      showAlert({ title: 'Required', message: 'Units per Box is required when Boxes is greater than 0.' });
      return;
    }
    if (pillBox * boxCnt + loose === 0) {
      showAlert({ title: 'Required', message: 'You must have at least some stock.' });
      return;
    }
    const existing = await getMedication(id);
    const data = {
      id,
      name: trimmedName,
      medicationType: medicationType.trim().replace(/\s+/g, ' '),
      milligramStrength: parseFloat(milligramStrength) || 0,
      strengthUnit: strengthUnit === 'custom' ? customUnit : 'mg',
      pillsPerBox: pillBox,
      boxCount: boxCnt,
      extraPills: loose,
      dailyDosage: (parseFloat(dailyDosage) || 1) * Math.max(1, parseInt(dosesPerInterval, 10) || 1),
      dosesPerInterval: Math.max(1, parseInt(dosesPerInterval, 10) || 1),
      dosageIntervalDays: intervalPreset === 'daily' ? 1 : intervalPreset === 'weekly' ? 7 : intervalPreset === 'monthly' ? 30 : intervalPreset === 'yearly' ? 365 : (parseInt(intervalValue, 10) || 1) * UNIT_MULTIPLIER[intervalUnit],
      lowStockThresholdDays: Math.min(365, Math.max(1, parseInt(lowStockThresholdDays, 10) || 30)),
      notes: notes.trim().replace(/\s+/g, ' ').replace(/\n{3,}/g, '\n\n'),
      periodStart: existing ? existing.periodStart : null,
    };
    await saveMedication(new Medication(data));
    navigation.goBack();
  };

  const field = (label: string, value: string, onChange: (t: string) => void, opts: { placeholder?: string; numeric?: boolean; integer?: boolean; multiline?: boolean; maxLength?: number; clampMin?: number; clampMax?: number } = {}) => (
    <View style={{ marginBottom: 14 }}>
      <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>{label}</Text>
      <TextInput
        style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
        value={value}
        onChangeText={t => {
          let v = opts.integer ? t.replace(/\D/g, '') : opts.numeric ? t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') : t;
          if (opts.clampMin !== undefined || opts.clampMax !== undefined) {
            const n = parseInt(v, 10);
            if (!isNaN(n)) {
              if (opts.clampMax !== undefined && n > opts.clampMax) v = String(opts.clampMax);
              if (opts.clampMin !== undefined && n < opts.clampMin) v = String(opts.clampMin);
            }
          }
          onChange(v);
        }}
        placeholder={opts.placeholder || ''} placeholderTextColor={colors.textSecondary}
        keyboardType={opts.numeric ? 'numeric' : 'default'}
        multiline={opts.multiline}
        maxLength={opts.maxLength}
      />
    </View>
  );

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} keyboardVerticalOffset={100} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.header, { backgroundColor: `${colors.primary}10` }]}>
          <View style={[styles.iconCircle, { backgroundColor: `${colors.primary}20` }]}>
            <Ionicons name="create-outline" size={32} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.textPrimary, fontSize: fonts['3xl'] }]}>Edit Medication</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary, fontSize: fonts.md }]}>Update medication details</Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Medication</Text>
          <View style={{ marginBottom: 14 }}>
            <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Medication Name</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
              value={name}
              onChangeText={t => setName(t.replace(/\s+/g, ' '))}
              placeholder="e.g. Amoxicillin" placeholderTextColor={colors.textSecondary}
              maxLength={100}
            />
          </View>
          <View style={{ marginBottom: 14 }}>
            <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Type of Medication</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
              value={medicationType}
              onChangeText={t => setMedicationType(t.replace(/\s+/g, ' '))}
              placeholder="e.g. Pill, Injection, etc..." placeholderTextColor={colors.textSecondary}
              maxLength={50}
            />
          </View>
          <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Strength</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
                value={milligramStrength}
                onChangeText={t => setMilligramStrength(t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))}
                placeholder="e.g. 500" placeholderTextColor={colors.textSecondary}
                keyboardType="numeric" maxLength={8}
              />
            </View>
            <TouchableOpacity
              style={{ width: 100, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
              onPress={() => setStrengthUnit(strengthUnit === 'mg' ? 'custom' : 'mg')}
            >
              <Text style={{ color: colors.textPrimary, fontSize: fonts.base }}>{strengthUnit === 'custom' ? (customUnit || 'Unit') : 'mg'}</Text>
              <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          {strengthUnit === 'custom' && (
            <View style={{ marginTop: 8 }}>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
                value={customUnit}
                onChangeText={t => setCustomUnit(t)}
                placeholder="e.g. mL" placeholderTextColor={colors.textSecondary}
                maxLength={10}
              />
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Stock</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>{field('Units per Box', pillsPerBox, setPillsPerBox, { numeric: true, integer: true, placeholder: 'e.g. 30', maxLength: 4 })}</View>
            <View style={{ flex: 1 }}>{field('Boxes', boxCount, setBoxCount, { numeric: true, integer: true, placeholder: 'e.g. 2', maxLength: 4 })}</View>
          </View>
          {field('Extra Loose Units', extraPills, setExtraPills, { numeric: true, placeholder: 'e.g. 5' })}
          {field('Low Stock Threshold (days)', lowStockThresholdDays, setLowStockThresholdDays, { numeric: true, integer: true, placeholder: 'e.g. 30', maxLength: 3, clampMin: 1, clampMax: 365 })}
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Dosage</Text>
          <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Unit</Text>
          <View style={{ paddingHorizontal: 4, marginBottom: 14 }}>
            <Slider
              style={{ width: '100%', height: 40 }}
              minimumValue={0.01}
              maximumValue={1}
              step={0.01}
              value={Math.min(Math.max(parseFloat(dailyDosage) || 1, 0.01), 1)}
              onValueChange={v => setDailyDosage(String(Math.round(v * 100) / 100))}
              minimumTrackTintColor={colors.primary}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.primary}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, marginTop: 2 }}>
              <Text style={{ fontSize: fonts.xs, color: colors.textSecondary }}>0.01</Text>
              <Text style={{ fontSize: fonts.sm, color: colors.textPrimary, fontWeight: '500' }}>{Math.min(Math.max(parseFloat(dailyDosage) || 1, 0.01), 1)}</Text>
              <Text style={{ fontSize: fonts.xs, color: colors.textSecondary }}>1</Text>
            </View>
          </View>
          <Text style={{ color: colors.textSecondary, fontSize: fonts.xs, marginTop: -6, marginBottom: 14, marginHorizontal: 6 }}>
            How much of an unit will you take?
          </Text>
          {field('Doses per Interval', dosesPerInterval, setDosesPerInterval, { numeric: true, integer: true, clampMin: 1, placeholder: 'e.g. 1', maxLength: 3 })}
          <Text style={{ color: colors.textSecondary, fontSize: fonts.xs, marginTop: -6, marginBottom: 14, marginHorizontal: 6 }}>
            How many times will you take your unit?
          </Text>
          <View style={{ marginBottom: 14 }}>
            <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Frequency</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {(['daily', 'weekly', 'monthly', 'yearly', 'custom'] as const).map(p => (
                <TouchableOpacity
                  key={p}
                  style={{
                    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8,
                    backgroundColor: intervalPreset === p ? colors.primary : colors.surface,
                    borderWidth: 1, borderColor: intervalPreset === p ? colors.primary : colors.border,
                  }}
                  onPress={() => {
                    if (p === 'daily') { setIntervalPreset('daily'); setIntervalValue('1'); setIntervalUnit('day'); }
                    else if (p === 'weekly') { setIntervalPreset('weekly'); setIntervalValue('1'); setIntervalUnit('week'); }
                    else if (p === 'monthly') { setIntervalPreset('monthly'); setIntervalValue('1'); setIntervalUnit('month'); }
                    else if (p === 'yearly') { setIntervalPreset('yearly'); setIntervalValue('1'); setIntervalUnit('year'); }
                    else setIntervalPreset('custom');
                  }}
                >
                  <Text style={{ fontSize: fonts.sm, fontWeight: '500', color: intervalPreset === p ? '#fff' : colors.textPrimary }}>{p === 'daily' ? 'Daily' : p === 'weekly' ? 'Weekly' : p === 'monthly' ? 'Monthly' : p === 'yearly' ? 'Yearly' : 'Custom'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          {intervalPreset === 'custom' && (
            <View style={{ marginBottom: 14 }}>
              <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Every</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <View style={{ flex: 1 }}>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
                    value={intervalValue}
                    onChangeText={t => setIntervalValue(t.replace(/\D/g, ''))}
                    placeholder="1" placeholderTextColor={colors.textSecondary}
                    keyboardType="numeric"
                    maxLength={3}
                  />
                </View>
                <TouchableOpacity
                  style={{ flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, backgroundColor: colors.surface }}
                  onPress={() => setUnitPickerOpen(true)}
                >
                  <Text style={{ color: colors.textPrimary, fontSize: fonts.base }}>{UNIT_LABELS[intervalUnit]}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Notes</Text>
          {field('Notes', notes, setNotes, { multiline: true, placeholder: 'Instructions, allergies, etc.', maxLength: 250 })}
        </View>

        <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={save} activeOpacity={0.8}>
          <Ionicons name="save-outline" size={18} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '600' }}>Save</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={unitPickerOpen} transparent animationType="slide" onRequestClose={() => setUnitPickerOpen(false)}>
        <TouchableOpacity style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }} activeOpacity={1} onPress={() => setUnitPickerOpen(false)}>
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 40 }}>
            <Text style={{ fontWeight: '600', marginBottom: 12, textAlign: 'center', color: colors.textPrimary, fontSize: fonts.xl }}>Select Interval Unit</Text>
            {(Object.keys(UNIT_MULTIPLIER) as Array<keyof typeof UNIT_MULTIPLIER>).map(u => (
              <TouchableOpacity
                key={u}
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, borderRadius: 8 }}
                onPress={() => { setIntervalUnit(u); setUnitPickerOpen(false); }}
              >
                <Text style={{ color: colors.textPrimary, fontSize: fonts.base }}>{UNIT_LABELS[u]}</Text>
                {intervalUnit === u && <Ionicons name="checkmark" size={20} color={colors.primary} />}
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={{ paddingVertical: 14, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8 }} onPress={() => setUnitPickerOpen(false)}>
              <Text style={{ color: colors.textSecondary, fontSize: fonts.base }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { alignItems: 'center', padding: 24, borderRadius: 16, marginBottom: 16 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontWeight: '700' },
  subtitle: { marginTop: 4 },
  section: { marginBottom: 16 },
  sectionTitle: { fontWeight: '600', marginBottom: 8 },
  row: { flexDirection: 'row', gap: 12 },
  label: { marginBottom: 4, fontWeight: '500' },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 52, borderRadius: 12, marginTop: 8 },
});
