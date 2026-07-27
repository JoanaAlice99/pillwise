import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import { StorageAccessFramework, readAsStringAsync } from 'expo-file-system/legacy';
import { Asset } from 'expo-asset';
import * as Sharing from 'expo-sharing';
import { useTheme } from '../utils/theme';
import { useAlert } from '../utils/alertContext';
import { getUserProfile, saveUserProfile, getAllMedications } from '../utils/database';
import { formatInterval } from '../utils/calculations';
import DateTimePicker from '@react-native-community/datetimepicker';

interface ProfileForm {
  firstName: string;
  secondName: string;
  lastName: string;
  birthdate: string;
  notes: string;
}

interface ProfileScreenProps {
  route?: { params?: { locked?: boolean } };
}


export default function ProfileScreen({ route }: ProfileScreenProps) {
  const { colors, fonts } = useTheme();
  const { showAlert } = useAlert();
  const isLocked = route?.params?.locked;
  const [p, setP] = useState<ProfileForm>({ firstName: '', secondName: '', lastName: '', birthdate: '', notes: '' });
  const [saved, setSaved] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    const profile = await getUserProfile();
    if (profile) setP(prev => ({ ...prev, ...profile }));
  };

  const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();
  const save = async () => {
    const cleaned = {
      ...p,
      firstName: collapse(p.firstName),
      secondName: collapse(p.secondName),
      lastName: collapse(p.lastName),
      birthdate: collapse(p.birthdate),
      notes: p.notes.replace(/\n{3,}/g, '\n\n').replace(/[^\S\n]+/g, ' ').trim(),
    };
    await saveUserProfile(cleaned);
    setP(cleaned);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleGenerateReport = async () => {
    try {
      const logoAsset = Asset.fromModule(require('../../assets/favicon.png'));
      await logoAsset.downloadAsync();
      const logoBase64 = await readAsStringAsync(logoAsset.localUri, { encoding: 'base64' });
      let logoHtml = `<img src="data:image/png;base64,${logoBase64}" width="42" height="42" style="border-radius: 10px;" alt="PillWise" />`;
      const meds = await getAllMedications();
      const name = [p.firstName, p.secondName, p.lastName].filter(Boolean).join(' ') || 'Not provided';
      const birthdate = p.birthdate
        ? new Date(p.birthdate + 'T00:00:00').toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
        : 'Not provided';
      const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

      const medRows = meds.map(m => {
        const depDays = m.dailyDosage > 0 ? Math.max(0, Math.ceil(m.totalPills / m.dailyDosage) - 1) : 0;
        const depDate = new Date();
        depDate.setDate(depDate.getDate() + depDays);
        const depDateStr = m.totalPills <= 0 ? '—' : depDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        return `
        <tr>
          <td>${escHtml(m.name)}</td>
          <td>${m.milligramStrength > 0 ? `${m.milligramStrength} ${m.strengthUnit || 'mg'}` : '—'}</td>
          <td>${m.dailyDosage}x ${formatInterval(m.dosageIntervalDays)}</td>
          <td>${m.totalPills}</td>

          <td>${depDateStr}</td>
          <td>${m.notes ? escHtml(m.notes) : '—'}</td>
        </tr>`;
      }).join('');

      const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  @page { margin: 20px; }
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; font-size: 12px; color: #333; line-height: 1.5; padding: 20px; }
  .logo-row { display: flex; align-items: center; gap: 14px; margin-bottom: 4px; }
  .logo-badge { width: 42px; height: 42px; border-radius: 10px; background-color: #1565C0; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .logo-badge span { color: #fff; font-size: 18px; font-weight: 800; letter-spacing: 0.5px; }
  .logo-text { display: flex; flex-direction: column; }
  h1 { font-size: 22px; color: #1565C0; margin: 0; }
  .logo-sub { color: #1565C0; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 2px; opacity: 0.7; }
  .subtitle { color: #666; font-size: 13px; margin-bottom: 24px; }
  .section-title { font-size: 15px; font-weight: 700; color: #1565C0; text-transform: uppercase; letter-spacing: 1px; margin-top: 24px; margin-bottom: 8px; border-bottom: 2px solid #1565C0; padding-bottom: 4px; }
  .info-row { margin-bottom: 3px; }
  .info-label { font-weight: 600; color: #555; }
  .info-value { color: #333; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { background-color: #1565C0; color: #fff; padding: 8px 10px; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; }
  td { padding: 8px 10px; border-bottom: 1px solid #e0e0e0; font-size: 12px; }
  tr:nth-child(even) { background-color: #f9f9f9; }
  .ok { color: #2E7D32; font-weight: 600; }
  .low { color: #E65100; font-weight: 600; }
  .footer { margin-top: 32px; font-size: 10px; color: #999; text-align: center; border-top: 1px solid #e0e0e0; padding-top: 12px; }
  .notes-block { background-color: #f5f5f5; padding: 12px; border-radius: 6px; margin-top: 6px; font-size: 12px; white-space: pre-wrap; }
</style>
</head>
<body>
  <div class="logo-row">
    ${logoHtml}
    <div class="logo-text">
      <h1>Medication Report</h1>
      <div class="logo-sub">PillWise</div>
    </div>
  </div>
  <div class="subtitle">Generated on ${today}</div>

  <div class="section-title">Personal Information</div>
  <div class="info-row"><span class="info-label">Name: </span><span class="info-value">${escHtml(name)}</span></div>
  <div class="info-row"><span class="info-label">Birthdate: </span><span class="info-value">${escHtml(birthdate)}</span></div>
  ${p.notes ? `<div class="info-row"><span class="info-label">Notes: </span><div class="notes-block">${escHtml(p.notes)}</div></div>` : ''}

  <div class="section-title">Medications (${meds.length})</div>
  ${meds.length === 0 ? '<p style="color: #999; font-style: italic;">No medications registered.</p>' : `
  <table>
    <thead>
      <tr><th>Name</th><th>Strength</th><th>Dosage</th><th>Stock (Units)</th><th>Depletion Date</th><th>Notes</th></tr>
    </thead>
    <tbody>${medRows}</tbody>
  </table>`}

  <div class="footer">Generated by PillWise v1.0</div>
</body>
</html>`;

      const { uri, base64 } = await Print.printToFileAsync({ html, base64: true });

      if (Platform.OS === 'android') {
        const permissions = await StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!permissions.granted) return;
        const pdfUri = await StorageAccessFramework.createFileAsync(permissions.directoryUri, `medical_report_${Date.now()}`, 'application/pdf');
        await StorageAccessFramework.writeAsStringAsync(pdfUri, base64, { encoding: 'base64' });
        showAlert({ title: 'Report Saved', message: 'Medical report saved successfully.' });
      } else {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
      }
    } catch {
      showAlert({ title: 'Error', message: 'Could not generate report.' });
    }
  };

  const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const inputStyle = [styles.input, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }];
  const disabledInput = isLocked ? { opacity: 0.6 } : {};

  const birthdateDisplay = p.birthdate
    ? new Date(p.birthdate + 'T00:00:00').toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : '';

  const handleValueChange = (_: any, selectedDate: Date) => {
    const y = selectedDate.getFullYear();
    const m = String(selectedDate.getMonth() + 1).padStart(2, '0');
    const d = String(selectedDate.getDate()).padStart(2, '0');
    setP(s => ({ ...s, birthdate: `${y}-${m}-${d}` }));
    setShowDatePicker(false);
  };

  const handleDismiss = () => {
    setShowDatePicker(false);
  };

  const birthdateParsed = p.birthdate ? new Date(p.birthdate + 'T00:00:00') : new Date(2000, 0, 1);

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} keyboardVerticalOffset={-15} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 33 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.header, { backgroundColor: `${colors.primary}10` }]}>
          <View style={[styles.avatar, { backgroundColor: `${colors.primary}20` }]}>
            <Ionicons name="person-outline" size={32} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.textPrimary, fontSize: fonts['3xl'] }]}>My Profile</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary, fontSize: fonts.md }]}>Your personal information</Text>
        </View>

        {isLocked && (
          <View style={styles.lockBanner}>
            <Ionicons name="lock-closed" size={18} color="#E65100" />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '600', color: '#E65100', fontSize: fonts.sm }}>Limited Access Mode</Text>
              <Text style={{ fontSize: fonts.xs, color: '#BF360C' }}>Only profile is visible.</Text>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Personal Information</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>First Name</Text>
              <TextInput style={[inputStyle, disabledInput]} value={p.firstName} onChangeText={t => setP(s => ({ ...s, firstName: t }))} placeholder="First name" placeholderTextColor={colors.textSecondary} editable={!isLocked} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Second Name</Text>
              <TextInput style={[inputStyle, disabledInput]} value={p.secondName} onChangeText={t => setP(s => ({ ...s, secondName: t }))} placeholder="Middle" placeholderTextColor={colors.textSecondary} editable={!isLocked} />
            </View>
          </View>
          <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Last Name</Text>
          <TextInput style={[inputStyle, disabledInput]} value={p.lastName} onChangeText={t => setP(s => ({ ...s, lastName: t }))} placeholder="Last name" placeholderTextColor={colors.textSecondary} editable={!isLocked} />
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textSecondary, fontSize: fonts.sm }]}>Birthdate</Text>
              {isLocked ? (
                <Text style={[inputStyle, { lineHeight: 21 }, disabledInput]}>{birthdateDisplay || 'Not set'}</Text>
              ) : (
                <>
                  <TouchableOpacity style={inputStyle} onPress={() => setShowDatePicker(true)} activeOpacity={0.7}>
                    <Text style={{ color: p.birthdate ? colors.textPrimary : colors.textSecondary, fontSize: fonts.base }}>
                      {birthdateDisplay || 'Select birthdate'}
                    </Text>
                  </TouchableOpacity>
                  {showDatePicker && (
                    <DateTimePicker value={birthdateParsed} mode="date" display="default" onValueChange={handleValueChange} onDismiss={handleDismiss} maximumDate={new Date()} />
                  )}
                </>
              )}
            </View>

          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Notes</Text>
          <TextInput style={[inputStyle, { minHeight: 100, textAlignVertical: 'top' }, disabledInput]}
            value={p.notes} onChangeText={t => setP(s => ({ ...s, notes: t }))}
            placeholder="Allergies, conditions, emergency info..." placeholderTextColor={colors.textSecondary}
            multiline editable={!isLocked} maxLength={500} />
        </View>

        {!isLocked && (
          <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={save} activeOpacity={0.8}>
            <Ionicons name="save-outline" size={18} color="#fff" />
            <Text style={styles.saveText}>{saved ? 'Saved!' : 'Save Profile'}</Text>
          </TouchableOpacity>
        )}
        {!isLocked && (
          <TouchableOpacity style={[styles.reportBtn, { backgroundColor: `${colors.primary}10`, borderColor: colors.primary }]} onPress={handleGenerateReport} activeOpacity={0.8}>
            <Ionicons name="document-text-outline" size={18} color={colors.primary} />
            <Text style={[styles.reportText, { color: colors.primary }]}>Generate Medical Report</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { alignItems: 'center', padding: 24, borderRadius: 16, marginBottom: 16 },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontWeight: '700' },
  subtitle: { marginTop: 4 },
  lockBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 10, backgroundColor: 'rgba(255,167,38,0.12)', marginBottom: 16 },
  section: { marginBottom: 20 },
  sectionTitle: { fontWeight: '600', marginBottom: 12 },
  row: { flexDirection: 'row', gap: 12 },
  label: { marginBottom: 4, marginTop: 8, fontWeight: '500' },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 12, marginTop: 8 },
  saveText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  reportBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 12, marginTop: 12, borderWidth: 1.5 },
  reportText: { fontSize: 15, fontWeight: '600' },
});
