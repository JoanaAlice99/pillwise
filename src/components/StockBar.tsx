import { View, StyleSheet } from 'react-native';
import { useTheme } from '../utils/theme';

interface StockBarProps {
  pct: number;
  ended: boolean;
  color: string;
}

export default function StockBar({ pct, ended, color }: StockBarProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: ended ? 'rgba(239,83,80,0.15)' : colors.border }]}>
      <View style={[styles.fill, { width: ended ? 0 : `${Math.min(pct * 100, 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 8 },
  fill: { height: '100%', borderRadius: 4 },
});
