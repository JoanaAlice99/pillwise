import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../utils/theme';
import { useAlert } from '../utils/alertContext';
import { getMedication, saveMedication } from '../utils/database';
import { Medication } from '../models/Medication';

type RootStackParamList = {
  AddMedication: { id?: number } | undefined;
};

type Props = NativeStackScreenProps<RootStackParamList, 'AddMedication'>;

interface FormState {
  name: string;
  medicationType: string;
  milligramStrength: string;
  strengthUnit: string;
  customUnit: string;
  pillsPerBox: string;
  boxCount: string;
  extraPills: string;
  dailyDosage: string;
  dosesPerInterval: string;
  intervalValue: string;
  intervalUnit: 'hour' | 'day' | 'week' | 'month' | 'year';
  intervalPreset: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
  lowStockThresholdDays: string;
  notes: string;
}

const UNIT_MULTIPLIER = { hour: 1/24, day: 1, week: 7, month: 30, year: 365 };
const UNIT_LABELS: Record<string, string> = { hour: 'Hour(s)', day: 'Day(s)', week: 'Week(s)', month: 'Month(s)', year: 'Year(s)' };

interface FieldOptions {
  placeholder?: string;
  numeric?: boolean;
  integer?: boolean;
  multiline?: boolean;
  maxLength?: number;
  clampMin?: number;
  clampMax?: number;
}

export default function AddMedicationScreen({ route, navigation }: Props) {
  const { colors, fonts } = useTheme();
  const { showAlert } = useAlert();
  const editId = route.params?.id;
  const [form, setForm] = useState<FormState>({
    name: '', medicationType: '', milligramStrength: '', strengthUnit: 'mg', customUnit: '', pillsPerBox: '', boxCount: '', extraPills: '0',
    dailyDosage: '', dosesPerInterval: '1', intervalValue: '1', intervalUnit: 'day', intervalPreset: 'daily', lowStockThresholdDays: '30', notes: '',
  });
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const [step, setStep] = useState(0);
  const totalSteps = 4;
  const stepTitles = ['Medication details', 'Stock information', 'Dosage configuration', 'Notes & additional info'];

  useEffect(() => {
    if (editId) loadMedication();
  }, [editId]);

  const loadMedication = async () => {
    const med = await getMedication(editId!);
    if (med) {
      const d = med.dosageIntervalDays || 1;
      let intervalValue = '1';
      let intervalUnit: FormState['intervalUnit'] = 'day';
      let intervalPreset: FormState['intervalPreset'] = 'custom';
      if (d === 1) { intervalPreset = 'daily'; }
      else if (d === 7) { intervalPreset = 'weekly'; intervalUnit = 'week'; }
      else if (d === 30) { intervalPreset = 'monthly'; intervalUnit = 'month'; }
      else if (d === 365) { intervalPreset = 'yearly'; intervalUnit = 'year'; }
      else {
        intervalPreset = 'custom';
        if (d >= 365 && d % 365 === 0) { intervalValue = String(d / 365); intervalUnit = 'year'; }
        else if (d >= 30 && d % 30 === 0) { intervalValue = String(d / 30); intervalUnit = 'month'; }
        else if (d >= 7 && d % 7 === 0) { intervalValue = String(d / 7); intervalUnit = 'week'; }
        else { intervalValue = String(d); }
      }
      const su = med.strengthUnit || 'mg';
      setForm({
        name: med.name,
        medicationType: med.medicationType || '',
        milligramStrength: String(med.milligramStrength || ''),
        strengthUnit: su === 'mg' ? 'mg' : 'custom',
        customUnit: su !== 'mg' ? su : '',
        pillsPerBox: String(med.pillsPerBox || ''),
        boxCount: String(med.boxCount || ''),
        extraPills: String(med.extraPills || '0'),
        dailyDosage: String(med.dailyDosage / med.intakesPerInterval),
        dosesPerInterval: String(med.dosesPerInterval || '1'),
        intervalValue, intervalUnit, intervalPreset,
        lowStockThresholdDays: String(med.lowStockThresholdDays || '30'),
        notes: med.notes || '',
      });
    }
  };

  const save = async () => {
    const name = form.name.trim().replace(/\s+/g, ' ');
    if (!name) {
      showAlert({ title: 'Required', message: 'Medication name is required.' });
      return;
    }
    const pillBox = parseInt(form.pillsPerBox, 10) || 0;
    const boxCnt = parseInt(form.boxCount, 10) || 0;
    const loose = parseInt(form.extraPills, 10) || 0;
    if (pillBox * boxCnt + loose === 0) {
      showAlert({ title: 'Required', message: 'You must have at least some stock (boxes, loose pills, or both).' });
      return;
    }
    const existing = editId ? await getMedication(editId) : null;
    const data = {
      id: editId || Date.now(),
      name,
      medicationType: form.medicationType.trim().replace(/\s+/g, ' '),
      milligramStrength: parseFloat(form.milligramStrength) || 0,
      strengthUnit: form.strengthUnit === 'custom' ? form.customUnit : 'mg',
      pillsPerBox: pillBox,
      boxCount: boxCnt,
      extraPills: loose,
      dailyDosage: (parseFloat(form.dailyDosage) || 1) * Math.max(1, parseInt(form.dosesPerInterval, 10) || 1),
      dosesPerInterval: Math.max(1, parseInt(form.dosesPerInterval, 10) || 1),
      dosageIntervalDays: form.intervalPreset === 'daily' ? 1 : form.intervalPreset === 'weekly' ? 7 : form.intervalPreset === 'monthly' ? 30 : form.intervalPreset === 'yearly' ? 365 : (parseInt(form.intervalValue, 10) || 1) * UNIT_MULTIPLIER[form.intervalUnit],
      lowStockThresholdDays: Math.min(365, Math.max(1, parseInt(form.lowStockThresholdDays, 10) || 30)),
      notes: form.notes.trim().replace(/\s+/g, ' ').replace(/\n{3,}/g, '\n\n'),
      createdAt: editId ? undefined : new Date().toISOString(),
      periodStart: existing ? existing.periodStart : null,
    };
    await saveMedication(new Medication(data));
    navigation.goBack();
  };

  const handleNext = () => {
    if (step === 0 && !form.name.trim()) {
      showAlert({ title: 'Required', message: 'Medication name is required.' });
      return;
    }
    if (step === 1) {
      const pillBox = parseInt(form.pillsPerBox, 10) || 0;
      const boxCnt = parseInt(form.boxCount, 10) || 0;
      const loose = parseFloat(form.extraPills) || 0;
      if (boxCnt > 0 && pillBox === 0) {
        showAlert({ title: 'Required', message: 'Units per Box is required when Boxes is greater than 0.' });
        return;
      }
      if (pillBox * boxCnt + loose === 0) {
        showAlert({ title: 'Required', message: 'You must have at least some stock.' });
        return;
      }
    }
    setStep(s => s + 1);
  };

  const field = (label: string, key: keyof FormState, opts: FieldOptions = {}) => (
    <View style={{ marginBottom: 14 }}>
      <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>{label}</Text>
      <TextInput
        style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
        value={form[key]}
        onChangeText={t => {
          let v: string = opts.integer ? t.replace(/\D/g, '') : opts.numeric ? t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') : t;
          if (opts.clampMin !== undefined || opts.clampMax !== undefined) {
            const n = parseInt(v, 10);
            if (!isNaN(n)) {
              if (opts.clampMax !== undefined && n > opts.clampMax) v = String(opts.clampMax);
              if (opts.clampMin !== undefined && n < opts.clampMin) v = String(opts.clampMin);
            }
          }
          setForm(f => ({ ...f, [key]: v }));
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
            <Ionicons name={editId ? 'create-outline' : 'add-circle-outline'} size={32} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.textPrimary, fontSize: fonts['3xl'] }]}>{editId ? 'Edit' : 'Add'} Medication</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary, fontSize: fonts.md }]}>
            {editId ? 'Update medication details' : stepTitles[step]}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 16 }}>
          {[0, 1, 2, 3].map(i => (
            <View key={i} style={{
              width: 10, height: 10, borderRadius: 5,
              backgroundColor: i === step ? colors.primary : i < step ? `${colors.primary}60` : colors.border,
            }} />
          ))}
        </View>

        {step === 0 && (
          <View style={styles.section}>
            <View style={{ marginBottom: 14 }}>
              <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Medication Name</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
                value={form.name}
                onChangeText={t => setForm(f => ({ ...f, name: t.replace(/\s+/g, ' ') }))}
                placeholder="e.g. Amoxicillin" placeholderTextColor={colors.textSecondary}
                maxLength={100}
              />
            </View>
            <View style={{ marginBottom: 14 }}>
              <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Type of Medication</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
                value={form.medicationType || ''}
                onChangeText={t => setForm(f => ({ ...f, medicationType: t.replace(/\s+/g, ' ') }))}
                placeholder="e.g. Pill, Injection, etc..." placeholderTextColor={colors.textSecondary}
                maxLength={50}
              />
            </View>
            <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Strength</Text>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
                  value={form.milligramStrength}
                  onChangeText={t => setForm(f => ({ ...f, milligramStrength: t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') }))}
                  placeholder="e.g. 500" placeholderTextColor={colors.textSecondary}
                  keyboardType="numeric" maxLength={8}
                />
              </View>
              <TouchableOpacity
                style={{ width: 100, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                onPress={() => setForm(f => ({ ...f, strengthUnit: f.strengthUnit === 'mg' ? 'custom' : 'mg' }))}
              >
                <Text style={{ color: colors.textPrimary, fontSize: fonts.base }}>{form.strengthUnit === 'custom' ? (form.customUnit || 'Unit') : 'mg'}</Text>
                <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {form.strengthUnit === 'custom' && (
              <View style={{ marginTop: 8 }}>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
                  value={form.customUnit}
                  onChangeText={t => setForm(f => ({ ...f, customUnit: t }))}
                  placeholder="e.g. mL" placeholderTextColor={colors.textSecondary}
                  maxLength={10}
                />
              </View>
            )}
          </View>
        )}

        {step === 1 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Stock</Text>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>{field('Units per Box', 'pillsPerBox', { numeric: true, integer: true, placeholder: 'e.g. 30', maxLength: 4 })}</View>
              <View style={{ flex: 1 }}>{field('Boxes', 'boxCount', { numeric: true, integer: true, placeholder: 'e.g. 2', maxLength: 4 })}</View>
            </View>
            {field('Extra Loose Units', 'extraPills', { numeric: true, placeholder: 'e.g. 5' })}
            {field('Low Stock Threshold (days)', 'lowStockThresholdDays', { numeric: true, integer: true, placeholder: 'e.g. 30', maxLength: 3, clampMin: 1, clampMax: 365 })}
          </View>
        )}

        {step === 2 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Dosage</Text>
            <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Unit</Text>
            <View style={{ paddingHorizontal: 4, marginBottom: 14 }}>
              <Slider
                style={{ width: '100%', height: 40 }}
                minimumValue={0.01}
                maximumValue={1}
                step={0.01}
                value={Math.min(Math.max(parseFloat(form.dailyDosage) || 1, 0.01), 1)}
                onValueChange={v => setForm(f => ({ ...f, dailyDosage: String(Math.round(v * 100) / 100) }))}
                minimumTrackTintColor={colors.primary}
                maximumTrackTintColor={colors.border}
                thumbTintColor={colors.primary}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, marginTop: 2 }}>
                <Text style={{ fontSize: fonts.xs, color: colors.textSecondary }}>0.01</Text>
                <Text style={{ fontSize: fonts.sm, color: colors.textPrimary, fontWeight: '500' }}>{Math.min(Math.max(parseFloat(form.dailyDosage) || 1, 0.01), 1)}</Text>
                <Text style={{ fontSize: fonts.xs, color: colors.textSecondary }}>1</Text>
              </View>
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: fonts.xs, marginTop: -6, marginBottom: 14, marginHorizontal: 6 }}>
              How much of an unit will you take?
            </Text>
            {field('Doses per Interval', 'dosesPerInterval', { numeric: true, integer: true, clampMin: 1, placeholder: 'e.g. 1', maxLength: 3 })}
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
                      backgroundColor: form.intervalPreset === p ? colors.primary : colors.surface,
                      borderWidth: 1, borderColor: form.intervalPreset === p ? colors.primary : colors.border,
                    }}
                    onPress={() => {
                      if (p === 'daily') setForm(f => ({ ...f, intervalPreset: 'daily', intervalValue: '1', intervalUnit: 'day' }));
                      else if (p === 'weekly') setForm(f => ({ ...f, intervalPreset: 'weekly', intervalValue: '1', intervalUnit: 'week' }));
                      else if (p === 'monthly') setForm(f => ({ ...f, intervalPreset: 'monthly', intervalValue: '1', intervalUnit: 'month' }));
                      else if (p === 'yearly') setForm(f => ({ ...f, intervalPreset: 'yearly', intervalValue: '1', intervalUnit: 'year' }));
                      else setForm(f => ({ ...f, intervalPreset: 'custom' }));
                    }}
                  >
                    <Text style={{ fontSize: fonts.sm, fontWeight: '500', color: form.intervalPreset === p ? '#fff' : colors.textPrimary }}>{p === 'daily' ? 'Daily' : p === 'weekly' ? 'Weekly' : p === 'monthly' ? 'Monthly' : p === 'yearly' ? 'Yearly' : 'Custom'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            {form.intervalPreset === 'custom' && (
              <View style={{ marginBottom: 14 }}>
                <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Every</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <View style={{ flex: 1 }}>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
                      value={form.intervalValue}
                      onChangeText={t => setForm(f => ({ ...f, intervalValue: t.replace(/\D/g, '') }))}
                      placeholder="1" placeholderTextColor={colors.textSecondary}
                      keyboardType="numeric"
                      maxLength={3}
                    />
                  </View>
                  <TouchableOpacity
                    style={{ flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, backgroundColor: colors.surface }}
                    onPress={() => setUnitPickerOpen(true)}
                  >
                    <Text style={{ color: colors.textPrimary, fontSize: fonts.base }}>{UNIT_LABELS[form.intervalUnit]}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

          <Modal visible={unitPickerOpen} transparent animationType="slide" onRequestClose={() => setUnitPickerOpen(false)}>
            <TouchableOpacity style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }} activeOpacity={1} onPress={() => setUnitPickerOpen(false)}>
              <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 40 }}>
                <Text style={{ fontWeight: '600', marginBottom: 12, textAlign: 'center', color: colors.textPrimary, fontSize: fonts.xl }}>Select Interval Unit</Text>
                {(Object.keys(UNIT_MULTIPLIER) as Array<keyof typeof UNIT_MULTIPLIER>).map(u => (
                  <TouchableOpacity
                    key={u}
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, borderRadius: 8 }}
                    onPress={() => { setForm(f => ({ ...f, intervalUnit: u })); setUnitPickerOpen(false); }}
                  >
                    <Text style={{ color: colors.textPrimary, fontSize: fonts.base }}>{UNIT_LABELS[u]}</Text>
                    {form.intervalUnit === u && <Ionicons name="checkmark" size={20} color={colors.primary} />}
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={{ paddingVertical: 14, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8 }} onPress={() => setUnitPickerOpen(false)}>
                  <Text style={{ color: colors.textSecondary, fontSize: fonts.base }}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </Modal>
        </View>
        )}

        {step === 3 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Notes</Text>
            {field('Notes', 'notes', { multiline: true, placeholder: 'Instructions, allergies, etc.', maxLength: 250 })}
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
          {step > 0 && (
            <View style={{ flex: 1 }}>
              <TouchableOpacity style={[styles.navBtn, { backgroundColor: colors.surface }]} onPress={() => setStep(s => s - 1)} activeOpacity={0.8}>
                <Ionicons name="arrow-back" size={18} color={colors.textPrimary} />
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Back</Text>
              </TouchableOpacity>
            </View>
          )}
          <View style={{ flex: 1 }}>
            {step < totalSteps - 1 ? (
              <TouchableOpacity style={[styles.navBtn, { backgroundColor: colors.primary }]} onPress={handleNext} activeOpacity={0.8}>
                <Text style={{ color: '#fff', fontWeight: '600' }}>Next</Text>
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={[styles.navBtn, { backgroundColor: colors.primary }]} onPress={save} activeOpacity={0.8}>
                <Ionicons name="save-outline" size={18} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '600' }}>{editId ? 'Update' : 'Save'}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </ScrollView>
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
  navBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 52, borderRadius: 12, flex: 1 },
});
