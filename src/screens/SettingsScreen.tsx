import { useState, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Switch, StyleSheet, Platform, Linking } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useTheme } from '../utils/theme';
import { useAlert } from '../utils/alertContext';
import { hasPin, removePin } from '../utils/pin';
import { exportAllMedications, importMedications, getAllMedications } from '../utils/database';

type RootStackParamList = {
  Pin: { mode: string };
};

interface SwatchItem {
  id: string;
  color: string;
}

const SWATCHES: SwatchItem[] = [
  { id: 'blue', color: '#1565C0' },
  { id: 'green', color: '#2E7D32' },
  { id: 'purple', color: '#7B1FA2' },
  { id: 'orange', color: '#E65100' },
  { id: 'teal', color: '#00695C' },
  { id: 'pink', color: '#C2185B' },
  { id: 'red', color: '#C62828' },
];

export default function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, fonts, isDark, fontSize, highlight, toggleTheme, setFont, setHL } = useTheme();
  const { showAlert } = useAlert();
  const [pinSet, setPinSet] = useState(false);

  useFocusEffect(useCallback(() => { hasPin().then(setPinSet); }, []));

  const handleExport = async () => {
    try {
      const json = await exportAllMedications();
      if (Platform.OS === 'android') {
        const permissions = await StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!permissions.granted) return;
        const fileUri = await StorageAccessFramework.createFileAsync(permissions.directoryUri, 'pillwise_backup', 'application/json');
        await StorageAccessFramework.writeAsStringAsync(fileUri, json, { encoding: 'utf8' });
        showAlert({ title: 'Exported', message: 'File saved successfully.' });
      } else {
        const file = new File(Paths.cache, 'pillwise_backup.json');
        file.write(json);
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
      }
    } catch {
      showAlert({ title: 'Error', message: 'Could not export data.' });
    }
  };

  const handleImport = async () => {
    try {
      const result = await File.pickFileAsync({ mimeTypes: ['application/json'] });
      if (result.canceled) return;
      const content = await result.result.text();
      const data = JSON.parse(content);
      if (!data.version || !Array.isArray(data.medications)) {
        showAlert({ title: 'Invalid File', message: 'This file was not created by PillWise export.' });
        return;
      }
      const existing = await getAllMedications();
      const msg = existing.length > 0
        ? `This will replace all ${existing.length} existing medication(s) with the data from the file. Continue?`
        : 'Import medication data from this file?';
      showAlert({
        title: 'Import Data',
        message: msg,
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Import', onPress: async () => {
            await importMedications(data.medications);
            showAlert({ title: 'Done', message: `${data.medications.length} medication(s) imported successfully.` });
          }},
        ],
      });
    } catch {
      showAlert({ title: 'Error', message: 'Could not import data. Make sure the file is a valid PillWise backup.' });
    }
  };

  const handleRemovePin = () => {
    showAlert({
      title: 'Remove PIN',
      message: 'Are you sure? PIN protection will be disabled.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: async () => {
          await removePin();
          setPinSet(false);
        }},
      ],
    });
  };

  const handleKoFi = () => {
    Linking.openURL('https://ko-fi.com/pillwise');
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.bg }]} contentContainerStyle={{ padding: 16, paddingTop: 33 }}>
      <View style={[styles.header, { backgroundColor: `${colors.primary}10` }]}>
        <View style={[styles.iconCircle, { backgroundColor: `${colors.primary}20` }]}>
          <Ionicons name="settings-outline" size={32} color={colors.primary} />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary, fontSize: fonts['3xl'] }]}>Settings</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary, fontSize: fonts.md }]}>App preferences and information</Text>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Appearance</Text>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, { color: colors.textPrimary, fontSize: fonts.base }]}>Dark Mode</Text>
            <Text style={[styles.rowDesc, { color: colors.textSecondary, fontSize: fonts.sm }]}>Switch between light and dark theme</Text>
          </View>
          <Switch value={isDark} onValueChange={toggleTheme} trackColor={{ false: colors.border, true: `${colors.primary}60` }} thumbColor={isDark ? colors.primary : '#f4f3f4'} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Accessibility</Text>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <Text style={[styles.rowLabel, { color: colors.textPrimary, fontSize: fonts.base }]}>Font Size</Text>
        </View>
        <View style={styles.sizeRow}>
          {(['small', 'normal', 'big'] as const).map(s => (
            <TouchableOpacity
              key={s}
              style={[styles.sizeBtn, { borderColor: colors.border, backgroundColor: fontSize === s ? `${colors.primary}12` : colors.surface }]}
              onPress={() => setFont(s)}
            >
              <Text style={[styles.sizeText, { color: fontSize === s ? colors.primary : colors.textPrimary, fontSize: fonts.base }]}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={[styles.row, { borderBottomWidth: 0, marginTop: 12 }]}>
          <Text style={[styles.rowLabel, { color: colors.textPrimary, fontSize: fonts.base }]}>Highlight Color</Text>
        </View>
        <View style={styles.swatchRow}>
          {SWATCHES.map(s => (
            <TouchableOpacity
              key={s.id}
              style={[styles.swatch, { backgroundColor: s.color }, highlight === s.id && styles.swatchActive]}
              onPress={() => setHL(s.id as any)}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Security</Text>
        {pinSet ? (
          <>
            <View style={[styles.row, { borderBottomWidth: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowLabel, { color: colors.textPrimary, fontSize: fonts.base }]}>PIN Code</Text>
                <Text style={[styles.rowDesc, { color: colors.textSecondary, fontSize: fonts.sm }]}>Change or remove your app access PIN</Text>
              </View>
              <TouchableOpacity style={[styles.changeBtn, { backgroundColor: `${colors.primary}18` }]} onPress={() => navigation.navigate('Pin', { mode: 'change' })}>
                <Text style={{ color: colors.primary, fontSize: fonts.base, fontWeight: '600' }}>Change</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.row, { borderBottomWidth: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowLabel, { color: colors.textPrimary, fontSize: fonts.base }]}>Remove PIN</Text>
                <Text style={[styles.rowDesc, { color: colors.textSecondary, fontSize: fonts.sm }]}>Disable PIN protection</Text>
              </View>
              <TouchableOpacity style={[styles.changeBtn, { backgroundColor: 'rgba(239,83,80,0.12)' }]} onPress={handleRemovePin}>
                <Text style={{ color: '#EF5350', fontSize: fonts.base, fontWeight: '600' }}>Remove</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <View style={[styles.row, { borderBottomWidth: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowLabel, { color: colors.textPrimary, fontSize: fonts.base }]}>PIN Code</Text>
              <Text style={[styles.rowDesc, { color: colors.textSecondary, fontSize: fonts.sm }]}>Set a PIN to protect your app</Text>
            </View>
            <TouchableOpacity style={[styles.changeBtn, { backgroundColor: `${colors.primary}18` }]} onPress={() => navigation.navigate('Pin', { mode: 'create' })}>
              <Text style={{ color: colors.primary, fontSize: fonts.base, fontWeight: '600' }}>Set Up</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Data Backup</Text>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, { color: colors.textPrimary, fontSize: fonts.base }]}>Export</Text>
            <Text style={[styles.rowDesc, { color: colors.textSecondary, fontSize: fonts.sm }]}>Save all medication data as a JSON file</Text>
          </View>
          <TouchableOpacity style={[styles.changeBtn, { backgroundColor: `${colors.primary}18`, flexDirection: 'row', alignItems: 'center' }]} onPress={handleExport}>
            <Ionicons name="download-outline" size={16} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: fonts.base, fontWeight: '600', marginLeft: 4 }}>Export</Text>
          </TouchableOpacity>
        </View>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, { color: colors.textPrimary, fontSize: fonts.base }]}>Import</Text>
            <Text style={[styles.rowDesc, { color: colors.textSecondary, fontSize: fonts.sm }]}>Restore medication data from a JSON backup file</Text>
          </View>
          <TouchableOpacity style={[styles.changeBtn, { backgroundColor: 'rgba(76,175,80,0.12)', flexDirection: 'row', alignItems: 'center' }]} onPress={handleImport}>
            <Ionicons name="cloud-upload-outline" size={16} color="#4CAF50" />
            <Text style={{ color: '#4CAF50', fontSize: fonts.base, fontWeight: '600', marginLeft: 4 }}>Import</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>Support The App ❤️</Text>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, { color: colors.textPrimary, fontSize: fonts.base }]}>Buy Me a Ko-fi</Text>
            <Text style={[styles.rowDesc, { color: colors.textSecondary, fontSize: fonts.sm }]}>Your contribution helps keep the app ad-free, fund new features, and cover development costs</Text>
          </View>
          <TouchableOpacity
            style={[styles.changeBtn, { backgroundColor: `${colors.primary}20`, flexDirection: 'row', alignItems: 'center' }]}
            onPress={handleKoFi}
          >
            <Ionicons name="cafe-outline" size={16} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: fonts.base, fontWeight: '600' }}>Support</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontSize: fonts.xl }]}>About</Text>
        {[{ label: 'Version', value: 'v1.0' }, { label: 'Description', value: 'Smart Medication Management' }].map((item, i) => (
          <View key={i} style={[styles.detailRow, { borderBottomWidth: i === 0 ? StyleSheet.hairlineWidth : 0, borderBottomColor: colors.border }]}>
            <Text style={[styles.detailLabel, { color: colors.textSecondary, fontSize: fonts.base }]}>{item.label}</Text>
            <Text style={[styles.detailValue, { color: colors.textPrimary, fontSize: fonts.base }]}>{item.value}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { alignItems: 'center', padding: 24, borderRadius: 16, marginBottom: 16 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontWeight: '700' },
  subtitle: { marginTop: 4 },
  section: { marginBottom: 20 },
  sectionTitle: { fontWeight: '600', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E7EB' },
  rowLabel: { fontWeight: '500' },
  rowDesc: { marginTop: 2 },
  changeBtn: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 8, minWidth: 100, alignItems: 'center' },
  sizeRow: { flexDirection: 'row', gap: 8 },
  sizeBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, borderWidth: 1, alignItems: 'center' },
  sizeText: { fontWeight: '600' },
  swatchRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  swatch: { width: 36, height: 36, borderRadius: 18 },
  swatchActive: { borderWidth: 3, borderColor: '#fff', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 4 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  detailLabel: {},
  detailValue: { fontWeight: '500', textAlign: 'right', maxWidth: '60%' },
});
