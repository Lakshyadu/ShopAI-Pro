import React, { useEffect, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from 'react-native';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';

export default function DashboardScreen() {
  const [data, setData] = useState<any>(null);
  const [prompt, setPrompt] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);

  const loadDashboard = async () => {
    try {
      const res = await fetch(`${API_URL}/api/dashboard`);
      setData(await res.json());
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const askCopilot = async () => {
    if (!prompt.trim()) return;
    setLoadingAi(true);
    try {
      const res = await fetch(`${API_URL}/api/ai/copilot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const json = await res.json();
      setAiReply(json.reply || json.detail);
    } finally {
      setLoadingAi(false);
    }
  };

  const generateAutoPO = async () => {
    setLoadingAi(true);
    try {
      const res = await fetch(`${API_URL}/api/ai/auto-reorder`, { method: 'POST' });
      const json = await res.json();
      setAiReply(json.draft_po || json.detail);
    } finally {
      setLoadingAi(false);
    }
  };

  if (!data) return <ActivityIndicator style={{ marginTop: 60 }} size="large" color="#4f46e5" />;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Store Command Center</Text>

      <View style={styles.grid}>
        <View style={styles.card}>
          <Text style={styles.kpiLabel}>Total Revenue</Text>
          <Text style={styles.kpiValue}>₹{data.metrics.total_revenue}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.kpiLabel}>Inventory Value</Text>
          <Text style={styles.kpiValue}>₹{data.metrics.inventory_value}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.kpiLabel}>Total SKUs</Text>
          <Text style={styles.kpiValue}>{data.metrics.total_products}</Text>
        </View>
        <View style={[styles.card, { borderColor: '#fca5a5', borderWidth: 1 }]}>
          <Text style={styles.kpiLabel}>Low Stock Alerts</Text>
          <Text style={[styles.kpiValue, { color: '#dc2626' }]}>{data.metrics.low_stock_count}</Text>
        </View>
      </View>

      <View style={styles.aiBox}>
        <View style={styles.aiHeader}>
          <Text style={styles.aiTitle}>✨ AI Retail Copilot & Automation</Text>
          <Pressable style={styles.poBtn} onPress={generateAutoPO}>
            <Text style={styles.poBtnText}>Auto-Draft Supplier PO</Text>
          </Pressable>
        </View>

        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Ask AI: 'Which products have highest profit margin?' or 'Summarize low stock risks'"
            value={prompt}
            onChangeText={setPrompt}
          />
          <Pressable style={styles.askBtn} onPress={askCopilot}>
            <Text style={styles.askBtnText}>Ask AI</Text>
          </Pressable>
        </View>

        {loadingAi && <ActivityIndicator style={{ marginVertical: 12 }} color="#4f46e5" />}
        {!!aiReply && (
          <View style={styles.replyCard}>
            <Text style={styles.replyText}>{aiReply}</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 20, maxWidth: 1100, width: '100%', alignSelf: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: '#0f172a' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { flex: 1, minWidth: 150, backgroundColor: '#fff', padding: 16, borderRadius: 12, elevation: 1 },
  kpiLabel: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  kpiValue: { fontSize: 24, fontWeight: '800', color: '#0f172a', marginTop: 6 },
  aiBox: { backgroundColor: '#eef2ff', padding: 18, borderRadius: 14, gap: 12 },
  aiHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  aiTitle: { fontSize: 18, fontWeight: '700', color: '#312e81' },
  poBtn: { backgroundColor: '#312e81', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  poBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  inputRow: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, backgroundColor: '#fff', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#c7d2fe' },
  askBtn: { backgroundColor: '#4f46e5', paddingHorizontal: 18, justifyContent: 'center', borderRadius: 10 },
  askBtnText: { color: '#fff', fontWeight: '700' },
  replyCard: { backgroundColor: '#fff', padding: 14, borderRadius: 10 },
  replyText: { color: '#1e293b', lineHeight: 22 },
});
