import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { api, jsonBody } from '../lib/api';

type Customer = {
  id: number;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  total_spent: number;
  order_count: number;
  last_purchase?: string | null;
};

const EMPTY = { name: '', phone: '', email: '', address: '', notes: '' };

export default function CustomersScreen() {
  const [rows, setRows] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedInvoices, setExpandedInvoices] = useState<any[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (q = '') => {
    try {
      setRows(await api(`/api/customers${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`));
      setError('');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced search (also does the first load).
  useEffect(() => {
    const t = setTimeout(() => load(search), 250);
    return () => clearTimeout(t);
  }, [search, load]);

  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const resetForm = () => {
    setForm(EMPTY);
    setEditingId(null);
  };

  const save = async () => {
    if (!form.name.trim()) {
      setError('Customer name is required.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editingId) {
        await api(`/api/customers/${editingId}`, jsonBody('PUT', form));
        setNotice('Customer updated.');
      } else {
        await api('/api/customers', jsonBody('POST', form));
        setNotice('Customer added.');
      }
      resetForm();
      await load(search);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (v: Customer) => {
    setEditingId(v.id);
    setForm({
      name: v.name || '',
      phone: v.phone || '',
      email: v.email || '',
      address: v.address || '',
      notes: v.notes || '',
    });
    setNotice('');
    setError('');
  };

  const remove = async (id: number) => {
    try {
      await api(`/api/customers/${id}`, { method: 'DELETE' });
      setNotice('Customer deleted. Their past invoices are kept.');
      if (editingId === id) resetForm();
      if (expandedId === id) setExpandedId(null);
      setConfirmDeleteId(null);
      await load(search);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const toggleExpand = async (id: number) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    try {
      const d = await api(`/api/customers/${id}`);
      setExpandedInvoices(d.invoices);
      setExpandedId(id);
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Customers</Text>

      {!!error && <Text style={styles.error}>{error}</Text>}
      {!!notice && <Text style={styles.notice}>{notice}</Text>}

      <View style={styles.formCard}>
        <Text style={styles.formTitle}>{editingId ? 'Edit Customer' : 'Add New Customer'}</Text>
        <View style={styles.formGrid}>
          <TextInput style={styles.input} placeholder="Customer name *" value={form.name} onChangeText={set('name')} />
          <TextInput style={styles.input} placeholder="Phone" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
          <TextInput
            style={styles.input}
            placeholder="Email"
            value={form.email}
            onChangeText={set('email')}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextInput style={styles.input} placeholder="Address" value={form.address} onChangeText={set('address')} />
        </View>
        <TextInput
          style={[styles.input, { minHeight: 60 }]}
          placeholder="Notes (preferences, birthday, credit terms...)"
          value={form.notes}
          onChangeText={set('notes')}
          multiline
        />
        <View style={styles.btnRow}>
          <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
            <Text style={styles.saveBtnText}>{saving ? 'Saving…' : editingId ? 'Update Customer' : 'Save Customer'}</Text>
          </Pressable>
          {editingId && (
            <Pressable style={styles.ghostBtn} onPress={resetForm}>
              <Text style={styles.ghostBtnText}>Cancel</Text>
            </Pressable>
          )}
        </View>
      </View>

      <TextInput
        style={[styles.input, { flex: 0 }]}
        placeholder="Search customers by name, phone or email"
        value={search}
        onChangeText={setSearch}
      />

      {loading && <ActivityIndicator color="#4f46e5" />}
      {!loading && rows.length === 0 && <Text style={styles.meta}>No customers found.</Text>}

      {rows.map((v) => (
        <View key={v.id} style={styles.card}>
          <View style={styles.cardTop}>
            <Pressable style={{ flex: 1 }} onPress={() => toggleExpand(v.id)}>
              <Text style={styles.name}>{v.name}</Text>
              <Text style={styles.meta}>
                {[v.phone, v.email].filter(Boolean).join(' • ') || 'No contact details'}
              </Text>
              {!!v.address && <Text style={styles.meta}>{v.address}</Text>}
              <Text style={styles.meta}>
                Lifetime spend: ₹{v.total_spent} • {v.order_count} order(s)
                {v.last_purchase ? ` • last: ${v.last_purchase.slice(0, 10)}` : ''}
              </Text>
            </Pressable>
            <View style={styles.actions}>
              <Pressable style={styles.smallBtn} onPress={() => startEdit(v)}>
                <Text style={styles.smallBtnText}>Edit</Text>
              </Pressable>
              {confirmDeleteId === v.id ? (
                <>
                  <Pressable style={[styles.smallBtn, styles.dangerBtn]} onPress={() => remove(v.id)}>
                    <Text style={[styles.smallBtnText, { color: '#fff' }]}>Confirm</Text>
                  </Pressable>
                  <Pressable style={styles.smallBtn} onPress={() => setConfirmDeleteId(null)}>
                    <Text style={styles.smallBtnText}>No</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable style={styles.smallBtn} onPress={() => setConfirmDeleteId(v.id)}>
                  <Text style={[styles.smallBtnText, { color: '#b91c1c' }]}>Delete</Text>
                </Pressable>
              )}
            </View>
          </View>

          {expandedId === v.id && (
            <View style={styles.details}>
              {!!v.notes && <Text style={styles.notes}>📝 {v.notes}</Text>}
              {expandedInvoices.length === 0 ? (
                <Text style={styles.meta}>No purchases yet. Type this exact name on the POS screen to link a sale.</Text>
              ) : (
                expandedInvoices.map((i) => (
                  <Text key={i.id} style={styles.meta}>
                    • Invoice #{i.id} — ₹{i.total} — {i.created_at}
                  </Text>
                ))
              )}
            </View>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14, maxWidth: 900, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  error: { color: '#991b1b', backgroundColor: '#fee2e2', padding: 10, borderRadius: 8 },
  notice: { color: '#065f46', backgroundColor: '#d1fae5', padding: 10, borderRadius: 8 },
  formCard: { backgroundColor: '#fff', padding: 16, borderRadius: 12, gap: 12 },
  formTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  input: { flex: 1, minWidth: 200, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, backgroundColor: '#fff' },
  btnRow: { flexDirection: 'row', gap: 10 },
  saveBtn: { backgroundColor: '#0f172a', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 8 },
  saveBtnText: { color: '#fff', fontWeight: '700' },
  ghostBtn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1' },
  ghostBtnText: { color: '#334155', fontWeight: '600' },
  card: { backgroundColor: '#fff', padding: 14, borderRadius: 10, gap: 8 },
  cardTop: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' },
  name: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 6 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1' },
  smallBtnText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  dangerBtn: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  details: { borderTopWidth: 1, borderColor: '#e2e8f0', paddingTop: 8, gap: 2 },
  notes: { fontSize: 13, color: '#334155', marginBottom: 4 },
});
