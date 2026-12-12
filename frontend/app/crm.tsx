import React, { useEffect, useState } from 'react';
import { ScrollView, View, Text, StyleSheet } from 'react-native';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';

export default function CRMScreen() {
  const [crm, setCrm] = useState<{ customers: any[]; suppliers: any[] }>({ customers: [], suppliers: [] });

  useEffect(() => {
    fetch(`${API_URL}/api/crm`)
      .then((res) => res.json())
      .then(setCrm);
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Customers & Suppliers</Text>

      <Text style={styles.sectionTitle}>Customers</Text>
      {crm.customers.map((c) => (
        <View key={c.id} style={styles.card}>
          <Text style={styles.name}>{c.name}</Text>
          <Text style={styles.meta}>Phone: {c.phone} • Lifetime Spend: ₹{c.total_spent}</Text>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Suppliers</Text>
      {crm.suppliers.map((s) => (
        <View key={s.id} style={styles.card}>
          <Text style={styles.name}>{s.name}</Text>
          <Text style={styles.meta}>Contact: {s.contact} • Email: {s.email}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14, maxWidth: 900, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#334155', marginTop: 8 },
  card: { backgroundColor: '#fff', padding: 14, borderRadius: 10 },
  name: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 2 },
});
