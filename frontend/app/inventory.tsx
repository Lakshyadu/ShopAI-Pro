import React, { useEffect, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';

export default function InventoryScreen() {
  const [products, setProducts] = useState<any[]>([]);
  const [scanning, setScanning] = useState(false);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [costPrice, setCostPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [stock, setStock] = useState('');

  const loadProducts = async () => {
    const res = await fetch(`${API_URL}/api/products`);
    setProducts(await res.json());
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const addProduct = async () => {
    if (!sku || !name || !sellPrice) return;
    await fetch(`${API_URL}/api/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku,
        name,
        category,
        cost_price: Number(costPrice) || 0,
        sell_price: Number(sellPrice),
        stock: Number(stock) || 0,
        min_stock: 5,
      }),
    });
    setSku('');
    setName('');
    setCostPrice('');
    setSellPrice('');
    setStock('');
    loadProducts();
  };

  const scanSupplierReceipt = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.length) return;

    setScanning(true);
    try {
      const asset = result.assets[0];
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const formData = new FormData();
      formData.append('file', blob, 'receipt.jpg');

      const res = await fetch(`${API_URL}/api/ai/scan-invoice`, {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (json.extracted_products) {
        for (const item of json.extracted_products) {
          await fetch(`${API_URL}/api/products`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...item, min_stock: 5 }),
          });
        }
        loadProducts();
      }
    } finally {
      setScanning(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Inventory & AI Bill Scanner</Text>
        <Pressable style={styles.scanBtn} onPress={scanSupplierReceipt}>
          <Text style={styles.scanBtnText}>📷 AI Scan Supplier Invoice</Text>
        </Pressable>
      </View>

      {scanning && <ActivityIndicator size="large" color="#4f46e5" />}

      <View style={styles.formCard}>
        <Text style={styles.formTitle}>Add New Product Manually</Text>
        <View style={styles.formGrid}>
          <TextInput style={styles.input} placeholder="SKU (e.g. SKU-201)" value={sku} onChangeText={setSku} />
          <TextInput style={styles.input} placeholder="Product Name" value={name} onChangeText={setName} />
          <TextInput style={styles.input} placeholder="Category" value={category} onChangeText={setCategory} />
          <TextInput style={styles.input} placeholder="Cost Price" keyboardType="numeric" value={costPrice} onChangeText={setCostPrice} />
          <TextInput style={styles.input} placeholder="Sell Price" keyboardType="numeric" value={sellPrice} onChangeText={setSellPrice} />
          <TextInput style={styles.input} placeholder="Initial Stock" keyboardType="numeric" value={stock} onChangeText={setStock} />
        </View>
        <Pressable style={styles.saveBtn} onPress={addProduct}>
          <Text style={styles.saveBtnText}>Save Product</Text>
        </Pressable>
      </View>

      <View style={styles.list}>
        {products.map((p) => (
          <View key={p.id} style={styles.row}>
            <View>
              <Text style={styles.prodName}>{p.name} ({p.sku})</Text>
              <Text style={styles.prodMeta}>{p.category} • Cost: ₹{p.cost_price} • Sell: ₹{p.sell_price}</Text>
            </View>
            <Text style={[styles.badge, p.stock <= p.min_stock && styles.badgeLow]}>
              Stock: {p.stock}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 16, maxWidth: 1000, width: '100%', alignSelf: 'center' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  title: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  scanBtn: { backgroundColor: '#4f46e5', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  scanBtnText: { color: '#fff', fontWeight: '700' },
  formCard: { backgroundColor: '#fff', padding: 16, borderRadius: 12, gap: 12 },
  formTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  input: { flex: 1, minWidth: 160, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10 },
  saveBtn: { backgroundColor: '#0f172a', padding: 12, borderRadius: 8, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700' },
  list: { gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', padding: 14, borderRadius: 10 },
  prodName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  prodMeta: { fontSize: 13, color: '#64748b' },
  badge: { backgroundColor: '#dcfce7', color: '#166534', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, fontWeight: '700' },
  badgeLow: { backgroundColor: '#fee2e2', color: '#991b1b' },
});
