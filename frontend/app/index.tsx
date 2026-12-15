import React, { useEffect, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { api, jsonBody } from '../lib/api';

export default function DashboardScreen() {
  const [data, setData] = useState<any>(null);
  const [loadError, setLoadError] = useState('');
  const [prompt, setPrompt] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [aiError, setAiError] = useState('');
  const [plan, setPlan] = useState<any[]>([]);
  const [loadingAi, setLoadingAi] = useState(false);

  const loadDashboard = async () => {
    try {
      setData(await api('/api/dashboard'));
      setLoadError('');
    } catch (err: any) {
      setLoadError(err.message);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const askCopilot = async () => {
    if (!prompt.trim()) return;
    setLoadingAi(true);
    setAiError('');
    setPlan([]);
    try {
      const json = await api('/api/ai/copilot', jsonBody('POST', { prompt }));
      setAiReply(json.reply);
    } catch (err: any) {
      setAiReply('');
      setAiError(err.message);
    } finally {
      setLoadingAi(false);
    }
  };

  const generateAutoPO = async () => {
    setLoadingAi(true);
    setAiError('');
    try {
      const json = await api('/api/ai/auto-reorder', { method: 'POST' });
      setAiReply(json.draft_po);
      setPlan(json.plan || []);
      // The reorder list is rule-based and always shown; this only reports if the AI email drafting failed.
      if (json.ai_error) setAiError(`AI drafting unavailable, showing a standard template instead. (${json.ai_error})`);
    } catch (err: any) {
      setAiReply('');
      setPlan([]);
      setAiError(err.message);
    } finally {
      setLoadingAi(false);
    }
  };

  if (loadError)
    return (
      <View style={{ padding: 20, gap: 12 }}>
        <Text style={styles.errorBox}>{loadError}</Text>
        <Pressable style={styles.poBtn} onPress={loadDashboard}>
          <Text style={styles.poBtnText}>Retry</Text>
        </Pressable>
      </View>
    );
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
        <View style={styles.card}>
          <Text style={styles.kpiLabel}>Vendors</Text>
          <Text style={styles.kpiValue}>{data.metrics.supplier_count}</Text>
        </View>
        <View style={[styles.card, { borderColor: '#fca5a5', borderWidth: 1 }]}>
          <Text style={styles.kpiLabel}>Low Stock Alerts</Text>
          <Text style={[styles.kpiValue, { color: '#dc2626' }]}>{data.metrics.low_stock_count}</Text>
        </View>
      </View>

      <View style={styles.aiBox}>
        <View style={styles.aiHeader}>
          <Text style={styles.aiTitle}>✨ AI Retail Copilot & Automation</Text>
          <Pressable style={styles.poBtn} onPress={generateAutoPO} disabled={loadingAi}>
            <Text style={styles.poBtnText}>Auto-Draft Supplier PO</Text>
          </Pressable>
        </View>

        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Ask AI: 'Which products have highest profit margin?' or 'Summarize low stock risks'"
            value={prompt}
            onChangeText={setPrompt}
            onSubmitEditing={askCopilot}
          />
          <Pressable style={styles.askBtn} onPress={askCopilot} disabled={loadingAi}>
            <Text style={styles.askBtnText}>Ask AI</Text>
          </Pressable>
        </View>

        {loadingAi && <ActivityIndicator style={{ marginVertical: 12 }} color="#4f46e5" />}
        {!!aiError && <Text style={styles.errorBox}>{aiError}</Text>}

        {plan.map((g) => (
          <View key={String(g.supplier_id)} style={styles.replyCard}>
            <Text style={styles.planTitle}>
              {g.supplier_name} — est. ₹{g.estimated_cost}
            </Text>
            {g.items.map((i: any) => (
              <Text key={i.product_id} style={styles.replyText}>
                • {i.name}: stock {i.stock} (min {i.min_stock}) → order {i.order_qty} × ₹{i.unit_cost} = ₹{i.line_cost}
              </Text>
            ))}
          </View>
        ))}

        {!!aiReply && (
          <View style={styles.replyCard}>
            <Text style={styles.replyText} selectable>
              {aiReply}
            </Text>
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
  replyCard: { backgroundColor: '#fff', padding: 14, borderRadius: 10, gap: 4 },
  planTitle: { fontWeight: '800', color: '#312e81', marginBottom: 2 },
  replyText: { color: '#1e293b', lineHeight: 22 },
  errorBox: { color: '#991b1b', backgroundColor: '#fee2e2', padding: 12, borderRadius: 10, lineHeight: 20 },
});
