import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { api, jsonBody } from '../lib/api';

type Vendor = {
  id: number;
  name: string;
  contact?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  product_count: number;
  low_stock_count: number;
};

type VendorProduct = {
  id: number;
  sku: string;
  name: string;
  category?: string;
  stock: number;
  min_stock: number;
  cost_price: number;
  sell_price: number;
  supplier_id?: number | null;
};

const EMPTY = { name: '', contact: '', email: '', address: '', notes: '' };
const EMPTY_NEW_PROD = { sku: '', name: '', cost_price: '', sell_price: '', stock: '' };

export default function VendorsScreen() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedProducts, setExpandedProducts] = useState<VendorProduct[]>([]);
  const [unassignedProducts, setUnassignedProducts] = useState<VendorProduct[]>([]);
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [prodDraft, setProdDraft] = useState<{
    name: string;
    sku: string;
    stock: string;
    cost_price: string;
    sell_price: string;
    min_stock: string;
  } | null>(null);
  const [addingProdForVendor, setAddingProdForVendor] = useState<number | null>(null);
  const [newProd, setNewProd] = useState(EMPTY_NEW_PROD);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (q = '') => {
    try {
      setVendors(await api(`/api/suppliers${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`));
      setError('');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshExpanded = useCallback(
    async (vendorId: number) => {
      const [detail, allProducts] = await Promise.all([
        api(`/api/suppliers/${vendorId}`),
        api('/api/products'),
      ]);
      setExpandedProducts(detail.products || []);
      setUnassignedProducts((allProducts || []).filter((p: VendorProduct) => !p.supplier_id));
      await load(search);
    },
    [load, search]
  );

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
      setError('Vendor name is required.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editingId) {
        await api(`/api/suppliers/${editingId}`, jsonBody('PUT', form));
        setNotice('Vendor updated.');
      } else {
        await api('/api/suppliers', jsonBody('POST', form));
        setNotice('Vendor added.');
      }
      resetForm();
      await load(search);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (v: Vendor) => {
    setEditingId(v.id);
    setForm({
      name: v.name || '',
      contact: v.contact || '',
      email: v.email || '',
      address: v.address || '',
      notes: v.notes || '',
    });
    setNotice('');
    setError('');
  };

  const remove = async (id: number) => {
    try {
      const res = await api(`/api/suppliers/${id}`, { method: 'DELETE' });
      setNotice(
        res.products_unlinked
          ? `Vendor deleted. ${res.products_unlinked} product(s) are now unassigned.`
          : 'Vendor deleted.'
      );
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
      setEditingProdId(null);
      setAddingProdForVendor(null);
      return;
    }
    try {
      const [d, allProducts] = await Promise.all([api(`/api/suppliers/${id}`), api('/api/products')]);
      setExpandedProducts(d.products || []);
      setUnassignedProducts((allProducts || []).filter((p: VendorProduct) => !p.supplier_id));
      setExpandedId(id);
      setEditingProdId(null);
      setAddingProdForVendor(null);
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  };

  const adjustVendorProductStock = async (
    vendorId: number,
    product: VendorProduct,
    payload: { delta?: number; stock?: number }
  ) => {
    setError('');
    setNotice('');
    try {
      const updated = await api(`/api/products/${product.id}/stock`, jsonBody('POST', payload));
      await refreshExpanded(vendorId);
      setNotice(
        payload.stock === 0
          ? `Emptied stock for ${updated.name} (Stock: 0).`
          : `Updated ${updated.name} stock to ${updated.stock}.`
      );
    } catch (e: any) {
      setError(e.message);
    }
  };

  const startEditProduct = (p: VendorProduct) => {
    if (editingProdId === p.id) {
      setEditingProdId(null);
      setProdDraft(null);
      return;
    }
    setEditingProdId(p.id);
    setProdDraft({
      name: p.name || '',
      sku: p.sku || '',
      stock: String(p.stock ?? 0),
      cost_price: String(p.cost_price ?? 0),
      sell_price: String(p.sell_price ?? ''),
      min_stock: String(p.min_stock ?? 5),
    });
    setError('');
    setNotice('');
  };

  const saveVendorProduct = async (vendorId: number, productId: number) => {
    if (!prodDraft) return;
    if (!prodDraft.name.trim() || !prodDraft.sku.trim()) {
      setError('Product name and SKU are required.');
      return;
    }
    const stockNum = Number(prodDraft.stock);
    const costNum = Number(prodDraft.cost_price);
    const sellNum = Number(prodDraft.sell_price);
    const minStockNum = Number(prodDraft.min_stock);
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      setError('Stock must be a whole number (0 or more).');
      return;
    }
    if (!Number.isFinite(costNum) || costNum < 0) {
      setError('Cost price must be 0 or more.');
      return;
    }
    if (!Number.isFinite(sellNum) || sellNum <= 0) {
      setError('Sell price must be greater than 0.');
      return;
    }
    if (!Number.isInteger(minStockNum) || minStockNum < 0) {
      setError('Min stock must be a whole number (0 or more).');
      return;
    }
    setError('');
    setNotice('');
    try {
      const updated = await api(
        `/api/products/${productId}`,
        jsonBody('PATCH', {
          name: prodDraft.name.trim(),
          sku: prodDraft.sku.trim(),
          stock: stockNum,
          cost_price: costNum,
          sell_price: sellNum,
          min_stock: minStockNum,
        })
      );
      setEditingProdId(null);
      setProdDraft(null);
      await refreshExpanded(vendorId);
      setNotice(`Updated "${updated.name}" (Stock: ${updated.stock}).`);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const linkProductToVendor = async (vendorId: number, productId: number) => {
    setError('');
    setNotice('');
    try {
      const updated = await api(`/api/products/${productId}`, jsonBody('PATCH', { supplier_id: vendorId }));
      await refreshExpanded(vendorId);
      setNotice(`Linked "${updated.name}" to vendor.`);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const unlinkProduct = async (vendorId: number, productId: number) => {
    setError('');
    setNotice('');
    try {
      await api(`/api/products/${productId}`, jsonBody('PATCH', { supplier_id: null }));
      await refreshExpanded(vendorId);
      setNotice('Product unlinked from vendor.');
    } catch (e: any) {
      setError(e.message);
    }
  };

  const addProductToVendor = async (vendorId: number) => {
    if (!newProd.sku.trim() || !newProd.name.trim() || !newProd.sell_price.trim()) {
      setError('SKU, product name, and sell price are required.');
      return;
    }
    const sellNum = Number(newProd.sell_price);
    const costNum = Number(newProd.cost_price) || 0;
    const stockNum = newProd.stock.trim() === '' ? 0 : Number(newProd.stock);
    if (!Number.isFinite(sellNum) || sellNum <= 0) {
      setError('Sell price must be greater than 0.');
      return;
    }
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      setError('Stock must be a whole number (0 or more).');
      return;
    }
    setError('');
    setNotice('');
    try {
      await api(
        '/api/products',
        jsonBody('POST', {
          sku: newProd.sku.trim(),
          name: newProd.name.trim(),
          category: 'General',
          cost_price: Math.max(0, costNum),
          sell_price: sellNum,
          stock: stockNum,
          min_stock: 5,
          supplier_id: vendorId,
        })
      );
      setNewProd(EMPTY_NEW_PROD);
      setAddingProdForVendor(null);
      await refreshExpanded(vendorId);
      setNotice('Product added to vendor stock list.');
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Vendors</Text>

      {!!error && <Text style={styles.error}>{error}</Text>}
      {!!notice && <Text style={styles.notice}>{notice}</Text>}

      <View style={styles.formCard}>
        <Text style={styles.formTitle}>{editingId ? 'Edit Vendor' : 'Add New Vendor'}</Text>
        <View style={styles.formGrid}>
          <TextInput style={styles.input} placeholder="Vendor name *" value={form.name} onChangeText={set('name')} />
          <TextInput style={styles.input} placeholder="Phone / contact" value={form.contact} onChangeText={set('contact')} />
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
          placeholder="Notes (payment terms, delivery days...)"
          value={form.notes}
          onChangeText={set('notes')}
          multiline
        />
        <View style={styles.btnRow}>
          <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
            <Text style={styles.saveBtnText}>{saving ? 'Saving…' : editingId ? 'Update Vendor' : 'Save Vendor'}</Text>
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
        placeholder="Search vendors by name, phone or email"
        value={search}
        onChangeText={setSearch}
      />

      {loading && <ActivityIndicator color="#4f46e5" />}
      {!loading && vendors.length === 0 && <Text style={styles.meta}>No vendors found.</Text>}

      {vendors.map((v) => (
        <View key={v.id} style={styles.card}>
          <View style={styles.cardTop}>
            <Pressable style={{ flex: 1 }} onPress={() => toggleExpand(v.id)}>
              <Text style={styles.name}>{v.name}</Text>
              <Text style={styles.meta}>
                {[v.contact, v.email].filter(Boolean).join(' • ') || 'No contact details'}
              </Text>
              {!!v.address && <Text style={styles.meta}>{v.address}</Text>}
              <Text style={styles.meta}>
                {v.product_count} product(s)
                {v.low_stock_count > 0 ? ` • ${v.low_stock_count} low on stock` : ''}
              </Text>
            </Pressable>
            <View style={styles.actions}>
              <Pressable style={[styles.smallBtn, expandedId === v.id && styles.stockOpenBtn]} onPress={() => toggleExpand(v.id)}>
                <Text style={[styles.smallBtnText, expandedId === v.id && { color: '#fff' }]}>
                  {expandedId === v.id ? 'Hide Stock' : 'Stock List'}
                </Text>
              </Pressable>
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

              <View style={styles.stockHeader}>
                <Text style={styles.stockHeading}>Vendor Stock List</Text>
                <Pressable
                  style={styles.addProdToggle}
                  onPress={() => {
                    setAddingProdForVendor(addingProdForVendor === v.id ? null : v.id);
                    setNewProd(EMPTY_NEW_PROD);
                  }}
                >
                  <Text style={styles.addProdToggleText}>
                    {addingProdForVendor === v.id ? 'Close Form' : '+ Add Product'}
                  </Text>
                </Pressable>
              </View>

              {addingProdForVendor === v.id && (
                <View style={styles.inlineBox}>
                  <Text style={styles.inlineTitle}>New Product for {v.name}</Text>
                  <View style={styles.formGrid}>
                    <TextInput
                      style={styles.input}
                      placeholder="SKU (e.g. SKU-301)"
                      value={newProd.sku}
                      onChangeText={(val) => setNewProd((p) => ({ ...p, sku: val }))}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Product Name"
                      value={newProd.name}
                      onChangeText={(val) => setNewProd((p) => ({ ...p, name: val }))}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Cost Price"
                      keyboardType="numeric"
                      value={newProd.cost_price}
                      onChangeText={(val) => setNewProd((p) => ({ ...p, cost_price: val }))}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Sell Price"
                      keyboardType="numeric"
                      value={newProd.sell_price}
                      onChangeText={(val) => setNewProd((p) => ({ ...p, sell_price: val }))}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Initial Stock"
                      keyboardType="numeric"
                      value={newProd.stock}
                      onChangeText={(val) => setNewProd((p) => ({ ...p, stock: val }))}
                    />
                  </View>
                  <Pressable style={styles.saveBtn} onPress={() => addProductToVendor(v.id)}>
                    <Text style={styles.saveBtnText}>Save Product to Vendor</Text>
                  </Pressable>
                </View>
              )}

              {expandedProducts.length === 0 ? (
                <Text style={styles.meta}>No products linked yet. Add a product above or link an unassigned one below.</Text>
              ) : (
                expandedProducts.map((p) => (
                  <View key={p.id} style={styles.prodCard}>
                    <View style={styles.prodRow}>
                      <View style={{ flex: 1, minWidth: 180 }}>
                        <Text style={styles.prodName}>
                          {p.name} ({p.sku})
                        </Text>
                        <Text style={styles.meta}>
                          Cost: ₹{p.cost_price} • Sell: ₹{p.sell_price} • Min: {p.min_stock}
                          {p.stock <= p.min_stock ? '  ⚠️ Low' : ''}
                        </Text>
                      </View>
                      <View style={styles.stockControls}>
                        <Pressable
                          style={[styles.qtyBtn, p.stock <= 0 && styles.disabledBtn]}
                          disabled={p.stock <= 0}
                          onPress={() => adjustVendorProductStock(v.id, p, { delta: -1 })}
                        >
                          <Text style={styles.qtyBtnText}>-1</Text>
                        </Pressable>
                        <Text style={[styles.badge, p.stock <= p.min_stock && styles.badgeLow]}>
                          Stock: {p.stock}
                        </Text>
                        <Pressable
                          style={[styles.qtyBtn, styles.plusBtn]}
                          onPress={() => adjustVendorProductStock(v.id, p, { delta: 1 })}
                        >
                          <Text style={styles.plusBtnText}>+1</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.qtyBtn, styles.plusBtn]}
                          onPress={() => adjustVendorProductStock(v.id, p, { delta: 5 })}
                        >
                          <Text style={styles.plusBtnText}>+5</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.qtyBtn, styles.emptyBtn, p.stock === 0 && styles.disabledBtn]}
                          disabled={p.stock === 0}
                          onPress={() => adjustVendorProductStock(v.id, p, { stock: 0 })}
                        >
                          <Text style={styles.emptyBtnText}>Empty</Text>
                        </Pressable>
                        <Pressable style={styles.editProdBtn} onPress={() => startEditProduct(p)}>
                          <Text style={styles.editProdBtnText}>{editingProdId === p.id ? 'Close' : 'Edit'}</Text>
                        </Pressable>
                        <Pressable style={styles.smallBtn} onPress={() => unlinkProduct(v.id, p.id)}>
                          <Text style={styles.smallBtnText}>Unlink</Text>
                        </Pressable>
                      </View>
                    </View>

                    {editingProdId === p.id && prodDraft && (
                      <View style={styles.inlineBox}>
                        <Text style={styles.inlineTitle}>Edit Product Name & Stock</Text>
                        <View style={styles.formGrid}>
                          <View style={styles.fieldWrap}>
                            <Text style={styles.fieldLabel}>Product Name</Text>
                            <TextInput
                              style={styles.input}
                              value={prodDraft.name}
                              onChangeText={(val) => setProdDraft({ ...prodDraft, name: val })}
                            />
                          </View>
                          <View style={styles.fieldWrap}>
                            <Text style={styles.fieldLabel}>SKU</Text>
                            <TextInput
                              style={styles.input}
                              value={prodDraft.sku}
                              onChangeText={(val) => setProdDraft({ ...prodDraft, sku: val })}
                            />
                          </View>
                          <View style={styles.fieldWrap}>
                            <Text style={styles.fieldLabel}>Stock Number</Text>
                            <TextInput
                              style={styles.input}
                              keyboardType="numeric"
                              value={prodDraft.stock}
                              onChangeText={(val) => setProdDraft({ ...prodDraft, stock: val })}
                            />
                          </View>
                          <View style={styles.fieldWrap}>
                            <Text style={styles.fieldLabel}>Cost Price (₹)</Text>
                            <TextInput
                              style={styles.input}
                              keyboardType="numeric"
                              value={prodDraft.cost_price}
                              onChangeText={(val) => setProdDraft({ ...prodDraft, cost_price: val })}
                            />
                          </View>
                          <View style={styles.fieldWrap}>
                            <Text style={styles.fieldLabel}>Sell Price (₹)</Text>
                            <TextInput
                              style={styles.input}
                              keyboardType="numeric"
                              value={prodDraft.sell_price}
                              onChangeText={(val) => setProdDraft({ ...prodDraft, sell_price: val })}
                            />
                          </View>
                          <View style={styles.fieldWrap}>
                            <Text style={styles.fieldLabel}>Min Stock</Text>
                            <TextInput
                              style={styles.input}
                              keyboardType="numeric"
                              value={prodDraft.min_stock}
                              onChangeText={(val) => setProdDraft({ ...prodDraft, min_stock: val })}
                            />
                          </View>
                        </View>
                        <View style={styles.btnRow}>
                          <Pressable style={styles.saveBtn} onPress={() => saveVendorProduct(v.id, p.id)}>
                            <Text style={styles.saveBtnText}>Save Stock & Name</Text>
                          </Pressable>
                          <Pressable
                            style={styles.ghostBtn}
                            onPress={() => {
                              setEditingProdId(null);
                              setProdDraft(null);
                            }}
                          >
                            <Text style={styles.ghostBtnText}>Cancel</Text>
                          </Pressable>
                        </View>
                      </View>
                    )}
                  </View>
                ))
              )}

              {unassignedProducts.length > 0 && (
                <View style={styles.linkSection}>
                  <Text style={styles.fieldLabel}>Link existing unassigned product to {v.name}:</Text>
                  <View style={styles.chipRow}>
                    {unassignedProducts.map((up) => (
                      <Pressable key={up.id} style={styles.chip} onPress={() => linkProductToVendor(v.id, up.id)}>
                        <Text style={styles.chipText}>
                          + {up.name} (Stock: {up.stock})
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14, maxWidth: 960, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  error: { color: '#991b1b', backgroundColor: '#fee2e2', padding: 10, borderRadius: 8 },
  notice: { color: '#065f46', backgroundColor: '#d1fae5', padding: 10, borderRadius: 8 },
  formCard: { backgroundColor: '#fff', padding: 16, borderRadius: 12, gap: 12 },
  formTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  input: { flex: 1, minWidth: 180, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, backgroundColor: '#fff' },
  btnRow: { flexDirection: 'row', gap: 10 },
  saveBtn: { backgroundColor: '#0f172a', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 8, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700' },
  ghostBtn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff' },
  ghostBtnText: { color: '#334155', fontWeight: '600' },
  card: { backgroundColor: '#fff', padding: 14, borderRadius: 10, gap: 8 },
  cardTop: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' },
  name: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff' },
  smallBtnText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  stockOpenBtn: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  dangerBtn: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  details: { borderTopWidth: 1, borderColor: '#e2e8f0', paddingTop: 10, gap: 10 },
  notes: { fontSize: 13, color: '#334155', marginBottom: 2 },
  stockHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  stockHeading: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  addProdToggle: { backgroundColor: '#eef2ff', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  addProdToggleText: { color: '#4338ca', fontWeight: '700', fontSize: 13 },
  prodCard: { backgroundColor: '#f8fafc', padding: 10, borderRadius: 8, gap: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  prodRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  prodName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  stockControls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  badge: { backgroundColor: '#dcfce7', color: '#166534', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, fontWeight: '700', fontSize: 12 },
  badgeLow: { backgroundColor: '#fee2e2', color: '#991b1b' },
  qtyBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff' },
  qtyBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  disabledBtn: { opacity: 0.4 },
  plusBtn: { backgroundColor: '#eef2ff', borderColor: '#c7d2fe' },
  plusBtnText: { fontSize: 12, fontWeight: '700', color: '#4338ca' },
  emptyBtn: { backgroundColor: '#fff1f2', borderColor: '#fecdd3' },
  emptyBtnText: { fontSize: 12, fontWeight: '700', color: '#be123c' },
  editProdBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 6, backgroundColor: '#0f172a' },
  editProdBtnText: { fontSize: 12, fontWeight: '700', color: '#fff' },
  inlineBox: { backgroundColor: '#fff', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', gap: 10 },
  inlineTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  fieldWrap: { flex: 1, minWidth: 160, gap: 4 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: '#475569' },
  linkSection: { gap: 6, paddingTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff' },
  chipText: { fontSize: 12, color: '#334155', fontWeight: '600' },
});
