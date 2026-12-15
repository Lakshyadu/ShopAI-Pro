import React, { useEffect, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { api, jsonBody } from '../lib/api';

export default function POSScreen() {
  const [products, setProducts] = useState<any[]>([]);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [lastInvoice, setLastInvoice] = useState<any>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  const loadData = async () => {
    try {
      const [prods, custs] = await Promise.all([api('/api/products'), api('/api/customers')]);
      setProducts(prods);
      setCustomers(custs);
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const updateCart = (id: number, delta: number, maxStock: number) => {
    setError('');
    setCart((prev) => {
      const next = (prev[id] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      if (next > maxStock) return prev;
      return { ...prev, [id]: next };
    });
  };

  const totalItemsInCart = Object.values(cart).reduce((a, b) => a + b, 0);

  const checkout = async () => {
    const items = Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([product_id, quantity]) => ({
        product_id: Number(product_id),
        quantity,
      }));
    if (items.length === 0) {
      setError('Add at least one item to the cart before completing a sale.');
      return;
    }

    setCheckingOut(true);
    setError('');
    try {
      const data = await api(
        '/api/checkout',
        jsonBody('POST', { customer_name: customerName.trim() || 'Walk-in Customer', items })
      );
      setLastInvoice(data);
      setCart({});
      await loadData();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setCheckingOut(false);
    }
  };

  const subtotal = products.reduce((sum, p) => sum + (cart[p.id] || 0) * p.sell_price, 0);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>POS Billing & Checkout</Text>

      {!!error && <Text style={styles.error}>{error}</Text>}

      <TextInput
        style={styles.input}
        value={customerName}
        onChangeText={setCustomerName}
        placeholder="Customer Name"
      />

      <View style={styles.chips}>
        {['Walk-in Customer', ...customers.map((c) => c.name)].map((n) => (
          <Pressable
            key={n}
            style={[styles.chip, customerName === n && styles.chipActive]}
            onPress={() => setCustomerName(n)}
          >
            <Text style={[styles.chipText, customerName === n && styles.chipTextActive]}>{n}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.list}>
        {products.map((p) => {
          const inCart = cart[p.id] || 0;
          return (
            <View key={p.id} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{p.name}</Text>
                <Text style={styles.itemMeta}>
                  ₹{p.sell_price} • Stock: {p.stock}
                  {p.supplier_name ? ` • ${p.supplier_name}` : ''}
                </Text>
              </View>
              <View style={styles.cartActions}>
                {inCart > 0 && (
                  <Pressable style={styles.minusBtn} onPress={() => updateCart(p.id, -1, p.stock)}>
                    <Text style={styles.minusBtnText}>-</Text>
                  </Pressable>
                )}
                <Pressable
                  disabled={p.stock === 0 || inCart >= p.stock}
                  style={[styles.addBtn, (p.stock === 0 || inCart >= p.stock) && { backgroundColor: '#cbd5e1' }]}
                  onPress={() => updateCart(p.id, 1, p.stock)}
                >
                  <Text style={styles.addBtnText}>
                    {p.stock === 0 ? 'Out of Stock' : `+ Add (${inCart})`}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.summary}>
        <Text style={styles.totalText}>
          {totalItemsInCart} item(s) • Subtotal: ₹{subtotal.toFixed(2)} (+18% GST)
        </Text>
        <Pressable
          style={[styles.checkoutBtn, (totalItemsInCart === 0 || checkingOut) && { opacity: 0.6 }]}
          disabled={totalItemsInCart === 0 || checkingOut}
          onPress={checkout}
        >
          <Text style={styles.checkoutText}>
            {checkingOut ? 'Processing Sale...' : 'Complete Sale & Generate Invoice'}
          </Text>
        </Pressable>
      </View>

      {lastInvoice && (
        <View style={styles.receipt}>
          <Text style={styles.receiptTitle}>✅ Invoice #{lastInvoice.invoice_id} Generated (Stock Updated)</Text>
          <Text>Customer: {lastInvoice.customer_name}</Text>
          <Text>Total Paid (incl. tax): ₹{lastInvoice.total}</Text>
          {(lastInvoice.items || []).map((it: any) => (
            <Text key={it.product_id} style={styles.receiptItem}>
              • {it.name} × {it.qty} = ₹{it.line_total}
            </Text>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 16, maxWidth: 900, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  error: { color: '#991b1b', backgroundColor: '#fee2e2', padding: 10, borderRadius: 8 },
  input: { backgroundColor: '#fff', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff' },
  chipActive: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  chipText: { fontSize: 13, color: '#334155' },
  chipTextActive: { color: '#fff', fontWeight: '700' },
  list: { gap: 10 },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 10,
    gap: 10,
  },
  itemName: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  itemMeta: { fontSize: 13, color: '#64748b' },
  cartActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  minusBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  minusBtnText: { color: '#991b1b', fontWeight: '800' },
  addBtn: { backgroundColor: '#4f46e5', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addBtnText: { color: '#fff', fontWeight: '700' },
  summary: { backgroundColor: '#0f172a', padding: 16, borderRadius: 12, gap: 10 },
  totalText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  checkoutBtn: { backgroundColor: '#10b981', padding: 12, borderRadius: 8, alignItems: 'center' },
  checkoutText: { color: '#fff', fontWeight: '800' },
  receipt: { backgroundColor: '#ecfdf5', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#6ee7b7', gap: 2 },
  receiptTitle: { fontWeight: '800', color: '#065f46', marginBottom: 4 },
  receiptItem: { color: '#065f46', fontSize: 13 },
});
