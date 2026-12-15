import React from 'react';
import { View, Text, Pressable, useWindowDimensions, StyleSheet } from 'react-native';
import { Slot, useRouter, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

const NAV_ITEMS = [
  { label: 'AI Dashboard', path: '/', icon: 'sparkles-outline' as const },
  { label: 'POS Billing', path: '/pos', icon: 'cart-outline' as const },
  { label: 'Inventory & Scan', path: '/inventory', icon: 'cube-outline' as const },
  { label: 'Vendors', path: '/vendors', icon: 'business-outline' as const },
  { label: 'Customers', path: '/customers', icon: 'people-outline' as const },
];

export default function RootLayout() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const router = useRouter();
  const pathname = usePathname();

  return (
    <View style={[styles.container, { flexDirection: isDesktop ? 'row' : 'column' }]}>
      {isDesktop && (
        <View style={styles.sidebar}>
          <Text style={styles.brand}>⚡ ShopAI Pro</Text>
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.path;
            return (
              <Pressable
                key={item.path}
                onPress={() => router.push(item.path as any)}
                style={[styles.navItem, active && styles.navItemActive]}
              >
                <Ionicons name={item.icon} size={20} color={active ? '#fff' : '#94a3b8'} />
                <Text style={[styles.navText, active && styles.navTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={styles.mainContent}>
        <Slot />
      </View>

      {!isDesktop && (
        <View style={styles.bottomBar}>
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.path;
            return (
              <Pressable key={item.path} onPress={() => router.push(item.path as any)} style={styles.tabItem}>
                <Ionicons name={item.icon} size={22} color={active ? '#4f46e5' : '#64748b'} />
                <Text style={[styles.tabText, active && { color: '#4f46e5', fontWeight: '700' }]}>
                  {item.label.split(' ')[0]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  sidebar: { width: 240, backgroundColor: '#0f172a', padding: 20, gap: 8 },
  brand: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 24 },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 10 },
  navItemActive: { backgroundColor: '#4f46e5' },
  navText: { color: '#94a3b8', fontSize: 15, fontWeight: '600' },
  navTextActive: { color: '#fff' },
  mainContent: { flex: 1 },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderColor: '#e2e8f0',
  },
  tabItem: { alignItems: 'center', gap: 4 },
  tabText: { fontSize: 11, color: '#64748b' },
});
