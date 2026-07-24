import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { clearDatabase } from './database';

const PIN_KEY = 'pillwise-pin';
const ATTEMPTS_KEY = 'pillwise-pin-attempts';


async function hashPin(pin: string): Promise<string> {
  return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin);
}

export async function getStoredHash(): Promise<string | null> {
  return await AsyncStorage.getItem(PIN_KEY);
}

export async function setStoredPin(pin: string): Promise<void> {
  await AsyncStorage.setItem(PIN_KEY, await hashPin(pin));
}

export async function hasPin(): Promise<boolean> {
  return !!(await getStoredHash());
}

export async function removePin(): Promise<void> {
  await AsyncStorage.removeItem(PIN_KEY);
}


export async function getAttempts(): Promise<number> {
  const n = await AsyncStorage.getItem(ATTEMPTS_KEY);
  return parseInt(n || '0', 10);
}

export async function setAttempts(n: number): Promise<void> {
  if (n <= 0) {
    await AsyncStorage.removeItem(ATTEMPTS_KEY);
  } else {
    await AsyncStorage.setItem(ATTEMPTS_KEY, String(n));
  }
}

export async function verifyPin(enteredPin: string): Promise<boolean> {
  const stored = await getStoredHash();
  if (!stored) return false;
  return (await hashPin(enteredPin)) === stored;
}

export async function clearAllData(): Promise<void> {
  await AsyncStorage.clear();
  try { await clearDatabase(); } catch {}
}
