import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, TextInput, ScrollView } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '../utils/theme';
import { AlertOptions } from '../utils/alertContext';

interface AlertDialogProps {
  visible: boolean;
  alert: AlertOptions | null;
  onClose: () => void;
}

export default function AlertDialog({ visible, alert, onClose }: AlertDialogProps) {
  const { colors, fonts } = useTheme();
  const [copied, setCopied] = useState(false);
  if (!alert) return null;

  const buttons = alert.buttons?.length ? alert.buttons : [{ text: 'OK', onPress: onClose }];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity style={[styles.dialog, { backgroundColor: colors.surface }]} activeOpacity={1} onPress={() => {}}>
          <Text style={[styles.title, { color: colors.textPrimary, fontSize: fonts.xl }]}>{alert.title}</Text>
          {alert.message && <Text style={[styles.message, { color: colors.textSecondary, fontSize: fonts.base }]}>{alert.message}</Text>}
          {alert.errorDetail && (
            <View style={styles.errorDetailContainer}>
              <ScrollView
                style={styles.errorDetailScroll}
                scrollEnabled
                showsVerticalScrollIndicator
              >
                <TextInput
                  style={[styles.errorDetail, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, fontSize: fonts.base }]}
                  value={alert.errorDetail}
                  editable={false}
                  multiline
                  scrollEnabled={false}
                />
              </ScrollView>
              <TouchableOpacity
                style={styles.copyButton}
                onPress={async () => {
                  const detail = alert.errorDetail;
                  if (!detail) return;
                  await Clipboard.setStringAsync(detail);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                <Text style={{ color: colors.primary, fontSize: fonts.base, fontWeight: '600' }}>
                  {copied ? 'Copied!' : 'Copy'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
          <View style={[styles.buttonRow, { borderTopColor: colors.border }]}>
            {buttons.map((btn, i) => {
              const isDestructive = btn.style === 'destructive';
              const isCancel = btn.style === 'cancel';
              return (
                <TouchableOpacity
                  key={i}
                  style={[styles.button, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.border }]}
                  onPress={() => { btn.onPress?.(); onClose(); }}
                >
                  <Text style={{
                    fontSize: fonts.base,
                    fontWeight: '600',
                    color: isDestructive ? colors.danger : isCancel ? colors.textSecondary : colors.primary,
                  }}>{btn.text}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  dialog: { width: '80%', maxWidth: 320, borderRadius: 16, overflow: 'hidden' },
  title: { fontWeight: '700', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4, textAlign: 'center' },
  message: { paddingHorizontal: 20, paddingBottom: 16, textAlign: 'center', lineHeight: 20 },
  buttonRow: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  button: { flex: 1, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  errorDetailContainer: { paddingHorizontal: 20, paddingBottom: 16 },
  errorDetailScroll: { maxHeight: 160, marginVertical: 4 },
  errorDetail: { borderWidth: 1, borderRadius: 8, padding: 8, textAlignVertical: 'top', minHeight: 80, width: '100%' },
  copyButton: { alignSelf: 'flex-end', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, marginTop: 4 },
});
