import React, { useEffect, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, Alert, StyleSheet } from 'react-native';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';

export default function POSScreen() {
  const [products, setProducts] = useState<any[]>([]);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [lastInvoice, setLastInvoice] = useState<any>(null);

  const loadProducts = async () => {
    const res = await fetch(`${API_URL}/api/products`);
    setProducts(await res.json());
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const addToCart = (id: number, maxStock: number) => {
    setCart((prev) => {
      const next = (prev[id] || 0) + 1;
      if (next > maxStock) return prev;
      return { ...prev, [id]: next };
    });
  };

  const checkout = async () => {
    const items = Object.entries(cart).map(([product_id, quantity]) => ({
      product_id: Number(product_id),
      quantity,
    }));
    const res = await fetch(`${API_URL}/api/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: customerName, items }),
    });
    const data = await res.json();
    if (!res.ok) {
      Alert.alert('Checkout Error', data.detail);
      return;
    }
    setLastInvoice(data);
    setCart({});
    loadProducts();
  };

  const subtotal = products.reduce((sum, p) => sum + (cart[p.id] || 0) * p.sell_price, 0);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>POS Billing & Checkout</Text>
      <TextInput
        style={styles.input}
        value={customerName}
        onChangeText={setCustomerName}
        placeholder="Customer Name"
      />

      <View style={styles.list}>
        {products.map((p) => (
          <View key={p.id} style={styles.itemRow}>
            <View>
              <Text style={styles.itemName}>{p.name}</Text>
              <Text style={styles.itemMeta}>₹{p.sell_price} • Stock: {p.stock}</Text>
            </View>
            <Pressable
              disabled={p.stock === 0}
              style={[styles.addBtn, p.stock === 0 && { backgroundColor: '#cbd5e1' }]}
              onPress={() => addToCart(p.id, p.stock)}
            >
              <Text style={styles.addBtnText}>+ Add ({cart[p.id] || 0})</Text>
            </Pressable>
          </View>
        ))}
      </View>

      <View style={styles.summary}>
        <Text style={styles.totalText}>Subtotal: ₹{subtotal.toFixed(2)} (+18% GST)</Text>
        <Pressable style={styles.checkoutBtn} onPress={checkout}>
          <Text style={styles.checkoutText}>Complete Sale & Generate Invoice</Text>
        </Pressable>
      </View>

      {lastInvoice && (
        <View style={styles.receipt}>
          <Text style={styles.receiptTitle}>✅ Invoice #{lastInvoice.invoice_id} Generated</Text>
          <Text>Customer: {lastInvoice.customer_name}</Text>
          <Text>Total Paid (incl. tax): ₹{lastInvoice.total}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 16, maxWidth: 900, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  input: { backgroundColor: '#fff', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1' },
  list: { gap: 10 },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 10,
  },
  itemName: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  itemMeta: { fontSize: 13, color: '#64748b' },
  addBtn: { backgroundColor: '#4f46e5', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addBtnText: { color: '#fff', fontWeight: '700' },
  summary: { backgroundColor: '#0f172a', padding: 16, borderRadius: 12, gap: 10 },
  totalText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  checkoutBtn: { backgroundColor: '#10b981', padding: 12, borderRadius: 8, alignItems: 'center' },
  checkoutText: { color: '#fff', fontWeight: '800' },
  receipt: { backgroundColor: '#ecfdf5', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#6ee7b7' },
  receiptTitle: { fontWeight: '800', color: '#065f46', marginBottom: 4 },
});
