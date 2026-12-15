import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, Platform, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { api, jsonBody } from '../lib/api';

type EditDraft = {
  sku: string;
  name: string;
  category: string;
  cost_price: string;
  sell_price: string;
  stock: string;
  min_stock: string;
  supplier_id: number | null;
};

export default function InventoryScreen() {
  const [products, setProducts] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // New product form
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [costPrice, setCostPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [stock, setStock] = useState('');
  const [vendorId, setVendorId] = useState<number | null>(null);

  // Filter & inline actions
  const [search, setSearch] = useState('');
  const [filterVendor, setFilterVendor] = useState<'all' | 'unassigned' | number>('all');
  const [assigningId, setAssigningId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const load = async () => {
    try {
      const [p, v] = await Promise.all([api('/api/products'), api('/api/suppliers')]);
      setProducts(p);
      setVendors(v);
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filterVendor === 'unassigned' && p.supplier_id !== null) return false;
      if (typeof filterVendor === 'number' && p.supplier_id !== filterVendor) return false;
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q) ||
        String(p.supplier_name || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, filterVendor]);

  const addProduct = async () => {
    if (!sku.trim() || !name.trim() || !sellPrice.trim()) {
      setError('SKU, product name, and sell price are required.');
      return;
    }
    const sellNum = Number(sellPrice);
    const costNum = Number(costPrice) || 0;
    const stockNum = stock.trim() === '' ? 0 : Number(stock);
    if (!Number.isFinite(sellNum) || sellNum <= 0) {
      setError('Sell price must be greater than 0.');
      return;
    }
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      setError('Initial stock must be a whole number (0 or more).');
      return;
    }
    setError('');
    setNotice('');
    try {
      await api(
        '/api/products',
        jsonBody('POST', {
          sku: sku.trim(),
          name: name.trim(),
          category: category.trim() || 'General',
          cost_price: Math.max(0, costNum),
          sell_price: sellNum,
          stock: stockNum,
          min_stock: 5,
          supplier_id: vendorId,
        })
      );
      setSku('');
      setName('');
      setCostPrice('');
      setSellPrice('');
      setStock('');
      setNotice('Product saved.');
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const assignVendor = async (productId: number, supplierId: number | null) => {
    setError('');
    try {
      const updated = await api(`/api/products/${productId}`, jsonBody('PATCH', { supplier_id: supplierId }));
      setProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));
      setAssigningId(null);
      setNotice('Vendor assignment updated.');
    } catch (e: any) {
      setError(e.message);
    }
  };

  const adjustStock = async (product: any, payload: { delta?: number; stock?: number }) => {
    setError('');
    setNotice('');
    try {
      const updated = await api(`/api/products/${product.id}/stock`, jsonBody('POST', payload));
      setProducts((prev) => prev.map((p) => (p.id === product.id ? updated : p)));
      if (editingId === product.id && editDraft) {
        setEditDraft({ ...editDraft, stock: String(updated.stock) });
      }
      setNotice(
        payload.stock === 0
          ? `Emptied stock for ${updated.name} (Stock: 0).`
          : `Updated ${updated.name} stock to ${updated.stock}.`
      );
    } catch (e: any) {
      setError(e.message);
    }
  };

  const startEdit = (p: any) => {
    if (editingId === p.id) {
      setEditingId(null);
      setEditDraft(null);
      return;
    }
    setAssigningId(null);
    setEditingId(p.id);
    setEditDraft({
      sku: String(p.sku ?? ''),
      name: String(p.name ?? ''),
      category: String(p.category ?? 'General'),
      cost_price: String(p.cost_price ?? 0),
      sell_price: String(p.sell_price ?? ''),
      stock: String(p.stock ?? 0),
      min_stock: String(p.min_stock ?? 5),
      supplier_id: p.supplier_id ?? null,
    });
    setError('');
    setNotice('');
  };

  const saveEdit = async (productId: number) => {
    if (!editDraft) return;
    if (!editDraft.name.trim() || !editDraft.sku.trim()) {
      setError('Product name and SKU are required.');
      return;
    }
    const costNum = Number(editDraft.cost_price);
    const sellNum = Number(editDraft.sell_price);
    const stockNum = Number(editDraft.stock);
    const minStockNum = Number(editDraft.min_stock);
    if (!Number.isFinite(costNum) || costNum < 0) {
      setError('Cost price must be 0 or more.');
      return;
    }
    if (!Number.isFinite(sellNum) || sellNum <= 0) {
      setError('Sell price must be greater than 0.');
      return;
    }
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      setError('Stock must be a whole number (0 or more).');
      return;
    }
    if (!Number.isInteger(minStockNum) || minStockNum < 0) {
      setError('Min stock must be a whole number (0 or more).');
      return;
    }

    setSavingEdit(true);
    setError('');
    setNotice('');
    try {
      const updated = await api(
        `/api/products/${productId}`,
        jsonBody('PATCH', {
          sku: editDraft.sku.trim(),
          name: editDraft.name.trim(),
          category: editDraft.category.trim() || 'General',
          cost_price: costNum,
          sell_price: sellNum,
          stock: stockNum,
          min_stock: minStockNum,
          supplier_id: editDraft.supplier_id,
        })
      );
      setProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));
      setEditingId(null);
      setEditDraft(null);
      setNotice(`Updated "${updated.name}" (Stock: ${updated.stock}).`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const scanSupplierReceipt = async () => {
    setError('');
    setNotice('');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.length) return;

    setScanning(true);
    try {
      const asset = result.assets[0];
      const formData = new FormData();
      if (Platform.OS === 'web') {
        const blob = await (await fetch(asset.uri)).blob();
        formData.append('file', blob, 'receipt.jpg');
      } else {
        // React Native needs the {uri, name, type} form; a Blob is not uploaded correctly.
        formData.append('file', { uri: asset.uri, name: 'receipt.jpg', type: asset.mimeType || 'image/jpeg' } as any);
      }
      if (vendorId) formData.append('supplier_id', String(vendorId));

      const json = await api('/api/ai/scan-invoice', { method: 'POST', body: formData });
      let added = 0;
      const skipped: string[] = [];
      for (const item of json.extracted_products || []) {
        try {
          await api('/api/products', jsonBody('POST', { ...item, min_stock: 5 }));
          added++;
        } catch (e: any) {
          skipped.push(`${item.name} (${e.message})`);
        }
      }
      setNotice(`Scan complete: ${added} product(s) added${vendorId ? ' to the selected vendor' : ''}.`);
      if (skipped.length) setError(`Skipped: ${skipped.join('; ')}`);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setScanning(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.headerRow}>
        <Text style={styles.title}>Inventory & AI Bill Scanner</Text>
        <Pressable style={styles.scanBtn} onPress={scanSupplierReceipt} disabled={scanning}>
          <Text style={styles.scanBtnText}>📷 AI Scan Supplier Invoice</Text>
        </Pressable>
      </View>

      {scanning && <ActivityIndicator size="large" color="#4f46e5" />}
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!!notice && <Text style={styles.notice}>{notice}</Text>}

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

        <Text style={styles.label}>Vendor (also used for scanned invoices)</Text>
        <View style={styles.chipRow}>
          <Pressable style={[styles.chip, vendorId === null && styles.chipActive]} onPress={() => setVendorId(null)}>
            <Text style={[styles.chipText, vendorId === null && styles.chipTextActive]}>None</Text>
          </Pressable>
          {vendors.map((v) => (
            <Pressable key={v.id} style={[styles.chip, vendorId === v.id && styles.chipActive]} onPress={() => setVendorId(v.id)}>
              <Text style={[styles.chipText, vendorId === v.id && styles.chipTextActive]}>{v.name}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable style={styles.saveBtn} onPress={addProduct}>
          <Text style={styles.saveBtnText}>Save Product</Text>
        </Pressable>
      </View>

      <View style={styles.filterBox}>
        <TextInput
          style={[styles.input, { backgroundColor: '#fff' }]}
          placeholder="Search stock by product name, SKU, or vendor..."
          value={search}
          onChangeText={setSearch}
        />
        <View style={styles.chipRow}>
          <Pressable
            style={[styles.chip, filterVendor === 'all' && styles.chipActive]}
            onPress={() => setFilterVendor('all')}
          >
            <Text style={[styles.chipText, filterVendor === 'all' && styles.chipTextActive]}>
              All ({products.length})
            </Text>
          </Pressable>
          <Pressable
            style={[styles.chip, filterVendor === 'unassigned' && styles.chipActive]}
            onPress={() => setFilterVendor('unassigned')}
          >
            <Text style={[styles.chipText, filterVendor === 'unassigned' && styles.chipTextActive]}>
              Unassigned
            </Text>
          </Pressable>
          {vendors.map((v) => (
            <Pressable
              key={v.id}
              style={[styles.chip, filterVendor === v.id && styles.chipActive]}
              onPress={() => setFilterVendor(v.id)}
            >
              <Text style={[styles.chipText, filterVendor === v.id && styles.chipTextActive]}>{v.name}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.list}>
        {filteredProducts.length === 0 && (
          <Text style={styles.prodMeta}>No matching products found.</Text>
        )}
        {filteredProducts.map((p) => (
          <View key={p.id} style={styles.rowWrap}>
            <View style={styles.row}>
              <View style={{ flex: 1, minWidth: 200 }}>
                <Text style={styles.prodName}>{p.name} ({p.sku})</Text>
                <Text style={styles.prodMeta}>
                  {p.category} • Cost: ₹{p.cost_price} • Sell: ₹{p.sell_price} • Min: {p.min_stock}
                </Text>
                <Pressable onPress={() => setAssigningId(assigningId === p.id ? null : p.id)}>
                  <Text style={styles.vendorLink}>
                    🏢 {p.supplier_name || 'No vendor — tap to assign'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.stockControls}>
                <Pressable
                  style={[styles.qtyBtn, p.stock <= 0 && styles.qtyBtnDisabled]}
                  disabled={p.stock <= 0}
                  onPress={() => adjustStock(p, { delta: -1 })}
                >
                  <Text style={styles.qtyBtnText}>-1</Text>
                </Pressable>
                <Text style={[styles.badge, p.stock <= p.min_stock && styles.badgeLow]}>
                  Stock: {p.stock}
                </Text>
                <Pressable style={[styles.qtyBtn, styles.plusBtn]} onPress={() => adjustStock(p, { delta: 1 })}>
                  <Text style={styles.plusBtnText}>+1</Text>
                </Pressable>
                <Pressable style={[styles.qtyBtn, styles.plusBtn]} onPress={() => adjustStock(p, { delta: 5 })}>
                  <Text style={styles.plusBtnText}>+5</Text>
                </Pressable>
                <Pressable
                  style={[styles.qtyBtn, styles.emptyBtn, p.stock === 0 && styles.qtyBtnDisabled]}
                  disabled={p.stock === 0}
                  onPress={() => adjustStock(p, { stock: 0 })}
                >
                  <Text style={styles.emptyBtnText}>Empty</Text>
                </Pressable>
                <Pressable style={styles.editBtn} onPress={() => startEdit(p)}>
                  <Text style={styles.editBtnText}>{editingId === p.id ? 'Close' : 'Edit'}</Text>
                </Pressable>
              </View>
            </View>

            {assigningId === p.id && (
              <View style={styles.chipRow}>
                <Pressable style={styles.chip} onPress={() => assignVendor(p.id, null)}>
                  <Text style={styles.chipText}>None</Text>
                </Pressable>
                {vendors.map((v) => (
                  <Pressable
                    key={v.id}
                    style={[styles.chip, p.supplier_id === v.id && styles.chipActive]}
                    onPress={() => assignVendor(p.id, v.id)}
                  >
                    <Text style={[styles.chipText, p.supplier_id === v.id && styles.chipTextActive]}>{v.name}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            {editingId === p.id && editDraft && (
              <View style={styles.editPanel}>
                <Text style={styles.editTitle}>Edit Product & Stock</Text>
                <View style={styles.formGrid}>
                  <View style={styles.fieldWrap}>
                    <Text style={styles.fieldLabel}>Product Name</Text>
                    <TextInput
                      style={styles.input}
                      value={editDraft.name}
                      onChangeText={(val) => setEditDraft({ ...editDraft, name: val })}
                      placeholder="Product Name"
                    />
                  </View>
                  <View style={styles.fieldWrap}>
                    <Text style={styles.fieldLabel}>SKU</Text>
                    <TextInput
                      style={styles.input}
                      value={editDraft.sku}
                      onChangeText={(val) => setEditDraft({ ...editDraft, sku: val })}
                      placeholder="SKU"
                    />
                  </View>
                  <View style={styles.fieldWrap}>
                    <Text style={styles.fieldLabel}>Stock Number</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={editDraft.stock}
                      onChangeText={(val) => setEditDraft({ ...editDraft, stock: val })}
                      placeholder="Stock"
                    />
                  </View>
                  <View style={styles.fieldWrap}>
                    <Text style={styles.fieldLabel}>Category</Text>
                    <TextInput
                      style={styles.input}
                      value={editDraft.category}
                      onChangeText={(val) => setEditDraft({ ...editDraft, category: val })}
                      placeholder="Category"
                    />
                  </View>
                  <View style={styles.fieldWrap}>
                    <Text style={styles.fieldLabel}>Cost Price (₹)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={editDraft.cost_price}
                      onChangeText={(val) => setEditDraft({ ...editDraft, cost_price: val })}
                      placeholder="Cost Price"
                    />
                  </View>
                  <View style={styles.fieldWrap}>
                    <Text style={styles.fieldLabel}>Sell Price (₹)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={editDraft.sell_price}
                      onChangeText={(val) => setEditDraft({ ...editDraft, sell_price: val })}
                      placeholder="Sell Price"
                    />
                  </View>
                  <View style={styles.fieldWrap}>
                    <Text style={styles.fieldLabel}>Min Stock Alert</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={editDraft.min_stock}
                      onChangeText={(val) => setEditDraft({ ...editDraft, min_stock: val })}
                      placeholder="Min Stock"
                    />
                  </View>
                </View>

                <Text style={styles.fieldLabel}>Vendor</Text>
                <View style={styles.chipRow}>
                  <Pressable
                    style={[styles.chip, editDraft.supplier_id === null && styles.chipActive]}
                    onPress={() => setEditDraft({ ...editDraft, supplier_id: null })}
                  >
                    <Text style={[styles.chipText, editDraft.supplier_id === null && styles.chipTextActive]}>None</Text>
                  </Pressable>
                  {vendors.map((v) => (
                    <Pressable
                      key={v.id}
                      style={[styles.chip, editDraft.supplier_id === v.id && styles.chipActive]}
                      onPress={() => setEditDraft({ ...editDraft, supplier_id: v.id })}
                    >
                      <Text style={[styles.chipText, editDraft.supplier_id === v.id && styles.chipTextActive]}>
                        {v.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.editActions}>
                  <Pressable
                    style={[styles.saveBtn, { flex: 1 }, savingEdit && { opacity: 0.6 }]}
                    disabled={savingEdit}
                    onPress={() => saveEdit(p.id)}
                  >
                    <Text style={styles.saveBtnText}>{savingEdit ? 'Saving...' : 'Save Changes'}</Text>
                  </Pressable>
                  <Pressable
                    style={styles.cancelBtn}
                    onPress={() => {
                      setEditingId(null);
                      setEditDraft(null);
                    }}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </Pressable>
                </View>
              </View>
            )}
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
  error: { color: '#991b1b', backgroundColor: '#fee2e2', padding: 10, borderRadius: 8 },
  notice: { color: '#065f46', backgroundColor: '#d1fae5', padding: 10, borderRadius: 8 },
  formCard: { backgroundColor: '#fff', padding: 16, borderRadius: 12, gap: 12 },
  formTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  input: { flex: 1, minWidth: 160, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, backgroundColor: '#fff' },
  label: { fontSize: 13, color: '#475569', fontWeight: '600' },
  filterBox: { gap: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff' },
  chipActive: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  chipText: { fontSize: 13, color: '#334155' },
  chipTextActive: { color: '#fff', fontWeight: '700' },
  saveBtn: { backgroundColor: '#0f172a', padding: 12, borderRadius: 8, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700' },
  list: { gap: 10 },
  rowWrap: { backgroundColor: '#fff', padding: 14, borderRadius: 10, gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  prodName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  prodMeta: { fontSize: 13, color: '#64748b' },
  vendorLink: { fontSize: 13, color: '#4f46e5', marginTop: 4 },
  stockControls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  badge: { backgroundColor: '#dcfce7', color: '#166534', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, fontWeight: '700' },
  badgeLow: { backgroundColor: '#fee2e2', color: '#991b1b' },
  qtyBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#f8fafc' },
  qtyBtnText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  qtyBtnDisabled: { opacity: 0.4 },
  plusBtn: { backgroundColor: '#eef2ff', borderColor: '#c7d2fe' },
  plusBtnText: { fontSize: 13, fontWeight: '700', color: '#4338ca' },
  emptyBtn: { backgroundColor: '#fff1f2', borderColor: '#fecdd3' },
  emptyBtnText: { fontSize: 13, fontWeight: '700', color: '#be123c' },
  editBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, backgroundColor: '#0f172a' },
  editBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  editPanel: { borderTopWidth: 1, borderColor: '#e2e8f0', paddingTop: 12, gap: 10, backgroundColor: '#f8fafc', padding: 12, borderRadius: 8 },
  editTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  fieldWrap: { flex: 1, minWidth: 160, gap: 4 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: '#475569' },
  editActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff', justifyContent: 'center' },
  cancelBtnText: { color: '#334155', fontWeight: '600' },
});
