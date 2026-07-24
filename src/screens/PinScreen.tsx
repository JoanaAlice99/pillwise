import { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../utils/theme';
import { getAttempts, setAttempts, setStoredPin, verifyPin, clearAllData } from '../utils/pin';

const MAX_ATTEMPTS = 5;

type PinMode = 'create' | 'unlock' | 'change';

interface PinScreenProps {
  mode: PinMode;
  onSuccess: (result?: string) => void;
}

export default function PinScreen({ mode, onSuccess }: PinScreenProps) {
  const { colors, fonts } = useTheme();
  const [digits, setDigits] = useState<number[]>([]);
  const [phase, setPhase] = useState<'enter' | 'confirm'>('enter');
  const [confirmDigits, setConfirmDigits] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [lockedOut, setLockedOut] = useState(false);
  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (mode === 'unlock') checkLockout();
  }, []);

  const checkLockout = async () => {
    const attempts = await getAttempts();
    if (attempts >= MAX_ATTEMPTS) setLockedOut(true);
  };

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  };

  const handleDigit = async (digit: number) => {
    if (lockedOut) return;

    if (phase === 'enter') {
      if (digits.length >= 4) return;
      const newDigits = [...digits, digit];
      setDigits(newDigits);

      if (newDigits.length === 4) {
        if (mode === 'unlock') {
          const matched = await verifyPin(newDigits.join(''));
          if (matched) {
            await setAttempts(0);
            onSuccess();
          } else {
            const attempts = (await getAttempts()) + 1;
            await setAttempts(attempts);
            if (attempts >= MAX_ATTEMPTS) {
              setLockedOut(true);
              setDigits([]);
            } else {
              setError(`Wrong PIN \u2014 ${MAX_ATTEMPTS - attempts} attempt${MAX_ATTEMPTS - attempts > 1 ? 's' : ''} remaining`);
              shake();
              setDigits([]);
            }
          }
        } else {
          setPhase('confirm');
          setConfirmDigits([]);
        }
      }
    } else if (phase === 'confirm') {
      if (confirmDigits.length >= 4) return;
      const newConfirm = [...confirmDigits, digit];
      setConfirmDigits(newConfirm);

      if (newConfirm.length === 4) {
        if (newConfirm.join('') === digits.join('')) {
          await setStoredPin(digits.join(''));
          await setAttempts(0);
          onSuccess();
        } else {
          setError('PINs do not match');
          shake();
          setPhase('enter');
          setDigits([]);
          setConfirmDigits([]);
        }
      }
    }
  };

  const handleBackspace = () => {
    if (lockedOut) return;
    if (phase === 'enter' && digits.length > 0) {
      setDigits(d => d.slice(0, -1));
    } else if (phase === 'confirm' && confirmDigits.length > 0) {
      setConfirmDigits(c => c.slice(0, -1));
    }
  };

  const handleReset = async () => {
    try {
      await clearAllData();
    } catch {}
    onSuccess('resetApp');
  };

  const currentDigits = phase === 'confirm' ? confirmDigits : digits;

  const title = lockedOut ? 'Too Many Attempts'
    : mode === 'create' ? 'Set PIN Code'
    : mode === 'change' ? 'Change PIN Code'
    : 'Enter PIN';
  const subtitle = lockedOut ? 'Reset the app to start fresh.'
    : phase === 'confirm' ? (mode === 'create' ? 'Confirm your PIN' : 'Confirm new PIN')
    : mode === 'unlock' ? 'Enter your 4-digit PIN'
    : 'Choose a 4-digit PIN';

  if (lockedOut) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <View style={{ alignItems: 'center', marginBottom: 32 }}>
          <View style={[styles.lockIcon, { backgroundColor: 'rgba(239,83,80,0.12)' }]}>
            <Ionicons name="lock-closed" size={28} color="#EF5350" />
          </View>
          <Text style={[styles.title, { color: colors.textPrimary, fontSize: fonts['3xl'] }]}>Too Many Attempts</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary, fontSize: fonts.md, marginTop: 8 }]}>
            Reset the app to start fresh.
          </Text>
        </View>
        <TouchableOpacity style={styles.resetBtn} onPress={handleReset} activeOpacity={0.8}>
          <Text style={styles.resetText}>Reset App</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={{ alignItems: 'center', marginBottom: 32 }}>
        <View style={[styles.iconCircle, { backgroundColor: `${colors.primary}20` }]}>
          <Ionicons name="lock-closed-outline" size={36} color={colors.primary} />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary, fontSize: fonts['3xl'] }]}>{title}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary, fontSize: fonts.md }]}>{subtitle}</Text>
      </View>

      <Animated.View style={[styles.dots, { transform: [{ translateX: shakeAnim }] }]}>
        {[0, 1, 2, 3].map(i => (
          <View key={i} style={[styles.dot, { backgroundColor: i < currentDigits.length ? colors.primary : colors.border }]} />
        ))}
      </Animated.View>

      {error ? (
        <Text style={[styles.error, { color: '#EF5350', fontSize: fonts.sm }]}>{error}</Text>
      ) : (
        <View style={{ height: 20 }} />
      )}

      <View style={styles.keypad}>
        <View style={styles.keyRow}>
          {[1, 2, 3].map(n => (
            <TouchableOpacity key={n} style={[styles.key, { backgroundColor: colors.surface }]} onPress={() => handleDigit(n)} activeOpacity={0.7}>
              <Text style={[styles.keyText, { color: colors.textPrimary }]}>{n}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.keyRow}>
          {[4, 5, 6].map(n => (
            <TouchableOpacity key={n} style={[styles.key, { backgroundColor: colors.surface }]} onPress={() => handleDigit(n)} activeOpacity={0.7}>
              <Text style={[styles.keyText, { color: colors.textPrimary }]}>{n}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.keyRow}>
          {[7, 8, 9].map(n => (
            <TouchableOpacity key={n} style={[styles.key, { backgroundColor: colors.surface }]} onPress={() => handleDigit(n)} activeOpacity={0.7}>
              <Text style={[styles.keyText, { color: colors.textPrimary }]}>{n}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.keyRow}>
          <View style={{ width: 84 }} />
          <TouchableOpacity style={[styles.key, { backgroundColor: colors.surface }]} onPress={() => handleDigit(0)} activeOpacity={0.7}>
            <Text style={[styles.keyText, { color: colors.textPrimary }]}>0</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.key, { backgroundColor: colors.surface }]} onPress={handleBackspace} activeOpacity={0.7}>
            <Ionicons name="backspace-outline" size={24} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {mode === 'unlock' && (
        <TouchableOpacity onPress={() => onSuccess('viewProfile')} style={{ marginTop: 16 }}>
          <Text style={[styles.textBtn, { color: colors.textSecondary, fontSize: fonts.md }]}>View Profile (no PIN)</Text>
        </TouchableOpacity>
      )}
      {mode === 'change' && (
        <TouchableOpacity onPress={() => onSuccess('cancel')} style={{ marginTop: 16 }}>
          <Text style={[styles.textBtn, { color: colors.textSecondary, fontSize: fonts.md }]}>Cancel</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  lockIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  title: { fontWeight: '700', textAlign: 'center', marginBottom: 4 },
  subtitle: { textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 16, marginBottom: 8 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  error: { textAlign: 'center', marginBottom: 8 },
  keypad: { alignItems: 'center', maxWidth: 300, width: '100%' },
  keyRow: { flexDirection: 'row', gap: 12, justifyContent: 'center', marginBottom: 12 },
  key: { width: 84, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 },
  keyText: { fontSize: 28, fontWeight: '600' },
  textBtn: { padding: 8 },
  resetBtn: { paddingHorizontal: 32, paddingVertical: 16, borderRadius: 12, backgroundColor: '#EF5350', minWidth: 200, alignItems: 'center' },
  resetText: { color: '#fff', fontSize: 17, fontWeight: '600' },
});
