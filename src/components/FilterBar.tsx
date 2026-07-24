import { ScrollView, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useTheme } from '../utils/theme';

type FilterKey = 'all' | 'instock' | 'low' | 'out' | 'pending';

interface FilterItem {
  key: FilterKey;
  label: string;
}

const FILTERS: FilterItem[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending Doses' },
  { key: 'low', label: 'Low Stock' },
  { key: 'out', label: 'Out of Stock' },
  { key: 'instock', label: 'In Stock' },
];

interface FilterBarProps {
  current: FilterKey;
  onSelect: (key: FilterKey) => void;
}

export default function FilterBar({ current, onSelect }: FilterBarProps) {
  const { colors, fonts } = useTheme();

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar} contentContainerStyle={styles.content}>
      {FILTERS.map(f => (
        <TouchableOpacity
          key={f.key}
          style={[
            styles.chip,
            {
              backgroundColor: current === f.key ? colors.primary : colors.surface,
              shadowColor: '#000',
            },
          ]}
          onPress={() => onSelect(f.key)}
        >
          <Text style={[
            styles.label,
            { color: current === f.key ? '#fff' : colors.textSecondary, fontSize: fonts.base },
          ]}>
            {f.label}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { paddingBottom: 12, marginTop: 4 },
  content: { paddingHorizontal: 16, flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  label: { fontWeight: '500' },
});
