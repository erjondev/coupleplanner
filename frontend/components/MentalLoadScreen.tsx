/**
 * Écran « Charge mentale » :
 *  - tableau de bord de la répartition de la charge entre les deux membres
 *    (et les items non assignés), avec alertes (en retard / à venir / stock bas) ;
 *  - liste des items groupés par catégorie, filtrables ;
 *  - bouton flottant pour ajouter un item (bibliothèque de suggestions ou
 *    formulaire personnalisé).
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  completeMentalLoadItem,
  consumeMentalLoadStock,
  deleteMentalLoadItem,
  getMentalLoadItems,
  getMentalLoadStats,
  updateMentalLoadItem,
} from '../lib/api';
import { confirmAction, notify } from '../lib/notify';
import { useAuth } from '../lib/auth-context';
import { COLORS } from '../lib/theme';
import { SIDEBAR_WIDTH, useIsWideWeb } from '../lib/responsive';
import { CATEGORY_META, CATEGORY_ORDER } from '../lib/mentalLoad';
import {
  MentalLoadFilter,
  MentalLoadItem,
  MentalLoadOwner,
  MentalLoadStats,
} from '../types';
import MentalLoadItemCard from './MentalLoadItemCard';
import MentalLoadItemModal from './MentalLoadItemModal';

const FILTERS: { value: MentalLoadFilter; label: string }[] = [
  { value: 'all', label: 'Tout' },
  { value: 'overdue', label: 'En retard' },
  { value: 'due_soon', label: 'À venir' },
  { value: 'low_stock', label: 'Stock bas' },
  { value: 'todo', label: 'À faire' },
];

type ListRow =
  | { kind: 'header'; category: keyof typeof CATEGORY_META; count: number }
  | { kind: 'item'; item: MentalLoadItem };

export default function MentalLoadScreen() {
  const { user, partner } = useAuth();
  const wideWeb = useIsWideWeb();

  const [items, setItems] = useState<MentalLoadItem[]>([]);
  const [stats, setStats] = useState<MentalLoadStats | null>(null);
  const [filter, setFilter] = useState<MentalLoadFilter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<MentalLoadItem | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [itemsRes, statsRes] = await Promise.all([
        getMentalLoadItems({ filter }),
        getMentalLoadStats(),
      ]);
      setItems(itemsRes.items);
      setStats(statsRes);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de chargement');
    } finally {
      setRefreshing(false);
    }
  }, [filter]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // --- actions ---

  const handleComplete = async (item: MentalLoadItem) => {
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: 'DONE' } : i))
    );
    try {
      const { item: updated } = await completeMentalLoadItem(item.id);
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      load();
    } catch {
      load();
    }
  };

  const handleConsume = async (item: MentalLoadItem) => {
    try {
      const { item: updated } = await consumeMentalLoadStock(item.id);
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      load();
    } catch {
      load();
    }
  };

  /** Cycle du porteur : non assigné -> moi -> partenaire -> non assigné. */
  const handleCycleOwner = async (item: MentalLoadItem) => {
    const next: MentalLoadOwner = !item.ownerId
      ? 'me'
      : item.ownerId === user?.id
        ? 'partner'
        : 'none';
    const label =
      next === 'me' ? 'Moi' : next === 'partner' ? partner?.name ?? 'Partenaire' : 'Non assigné';
    try {
      const { item: updated } = await updateMentalLoadItem(item.id, { owner: next });
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      notify('Porteur mis à jour', `« ${item.title} » est désormais porté par ${label}.`);
      load();
    } catch (e) {
      notify('Erreur', e instanceof Error ? e.message : 'Réassignation impossible');
    }
  };

  const handleDelete = async (item: MentalLoadItem) => {
    const ok = await confirmAction(
      'Supprimer l’item',
      `« ${item.title} » sera définitivement supprimé.`,
      'Supprimer'
    );
    if (!ok) return;
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    try {
      await deleteMentalLoadItem(item.id);
      load();
    } catch {
      load();
    }
  };

  // --- liste groupée par catégorie ---

  const rows = useMemo<ListRow[]>(() => {
    const byCat = new Map<string, MentalLoadItem[]>();
    for (const it of items) {
      const arr = byCat.get(it.category) ?? [];
      arr.push(it);
      byCat.set(it.category, arr);
    }
    const out: ListRow[] = [];
    for (const c of CATEGORY_ORDER) {
      const arr = byCat.get(c);
      if (!arr || arr.length === 0) continue;
      out.push({ kind: 'header', category: c, count: arr.length });
      for (const it of arr) out.push({ kind: 'item', item: it });
    }
    return out;
  }, [items]);

  // --- barres de répartition ---

  const ownerRows = useMemo(() => {
    if (!stats) return [];
    const max = Math.max(1, stats.owners.me.total, stats.owners.partner.total, stats.owners.unassigned.total);
    return (['me', 'partner', 'unassigned'] as const).map((key) => {
      const o = stats.owners[key];
      return { key, ...o, pct: o.total / max };
    });
  }, [stats]);

  const ownerName = (key: 'me' | 'partner' | 'unassigned') =>
    key === 'me' ? 'Moi' : key === 'partner' ? partner?.name ?? 'Partenaire' : 'Non assigné';

  return (
    <View style={[styles.container, wideWeb && { paddingLeft: SIDEBAR_WIDTH }]}>
      {error && <Text style={styles.error}>{error}</Text>}

      <FlatList
        data={rows}
        keyExtractor={(r) => (r.kind === 'header' ? `h-${r.category}` : `i-${r.item.id}`)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
        ListHeaderComponent={
          <View>
            {/* --- Tableau de bord : répartition de la charge --- */}
            {stats && (
              <View style={styles.dashboard}>
                <Text style={styles.dashboardTitle}>Répartition de la charge mentale</Text>
                <View style={styles.alertChips}>
                  {stats.overdue > 0 && (
                    <TouchableOpacity
                      style={[styles.alertChip, styles.alertChipRed]}
                      onPress={() => setFilter(filter === 'overdue' ? 'all' : 'overdue')}
                    >
                      <Text style={styles.alertChipText}>{stats.overdue} en retard</Text>
                    </TouchableOpacity>
                  )}
                  {stats.dueSoon > 0 && (
                    <TouchableOpacity
                      style={[styles.alertChip, styles.alertChipOrange]}
                      onPress={() => setFilter(filter === 'due_soon' ? 'all' : 'due_soon')}
                    >
                      <Text style={styles.alertChipText}>{stats.dueSoon} à venir</Text>
                    </TouchableOpacity>
                  )}
                  {stats.lowStock > 0 && (
                    <TouchableOpacity
                      style={[styles.alertChip, styles.alertChipAmber]}
                      onPress={() => setFilter(filter === 'low_stock' ? 'all' : 'low_stock')}
                    >
                      <Text style={styles.alertChipText}>{stats.lowStock} stock bas</Text>
                    </TouchableOpacity>
                  )}
                </View>
                {ownerRows.map((o) => (
                  <View key={o.key} style={styles.ownerRow}>
                    <View style={styles.ownerHeader}>
                      <Text style={styles.ownerName}>{ownerName(o.key)}</Text>
                      <Text style={styles.ownerCount}>{o.total} item{o.total > 1 ? 's' : ''}</Text>
                    </View>
                    <View style={styles.bar}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${o.pct * 100}%`,
                            backgroundColor:
                              o.key === 'me'
                                ? COLORS.primary
                                : o.key === 'partner'
                                  ? COLORS.secondary
                                  : '#BDC3C7',
                          },
                        ]}
                      />
                    </View>
                    {(o.overdue > 0 || o.dueSoon > 0 || o.lowStock > 0) && (
                      <Text style={styles.ownerSub}>
                        {[
                          o.overdue > 0 && `${o.overdue} en retard`,
                          o.dueSoon > 0 && `${o.dueSoon} à venir`,
                          o.lowStock > 0 && `${o.lowStock} stock bas`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            )}

            {/* --- Filtres --- */}
            <View style={styles.filters}>
              {FILTERS.map((f) => (
                <TouchableOpacity
                  key={f.value}
                  style={[styles.filterChip, filter === f.value && styles.filterChipActive]}
                  onPress={() => setFilter(f.value)}
                >
                  <Text
                    style={[styles.filterText, filter === f.value && styles.filterTextActive]}
                  >
                    {f.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        }
        renderItem={({ item: row }) =>
          row.kind === 'header' ? (
            <View style={styles.sectionHeader}>
              <Ionicons
                name={CATEGORY_META[row.category].icon}
                size={16}
                color={CATEGORY_META[row.category].color}
              />
              <Text style={[styles.sectionTitle, { color: CATEGORY_META[row.category].color }]}>
                {CATEGORY_META[row.category].label}
              </Text>
              <Text style={styles.sectionCount}>{row.count}</Text>
            </View>
          ) : (
            <MentalLoadItemCard
              item={row.item}
              onComplete={handleComplete}
              onConsume={handleConsume}
              onCycleOwner={handleCycleOwner}
              onEdit={setEditing}
              onDelete={handleDelete}
            />
          )
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {filter === 'all'
              ? 'Aucun item de charge mentale. Ajoutez-en depuis la bibliothèque.'
              : 'Aucun item dans ce filtre.'}
          </Text>
        }
      />

      {/* Bouton flottant d'ajout */}
      <TouchableOpacity style={styles.fab} onPress={() => setCreating(true)} activeOpacity={0.8}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      <MentalLoadItemModal
        item={editing}
        visible={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSaved={load}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.primaryLight },
  list: { padding: 16, paddingBottom: 96 },
  error: { color: '#C0392B', textAlign: 'center', padding: 8 },
  dashboard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  dashboardTitle: { fontSize: 15, fontWeight: '700', color: '#2C3E50', marginBottom: 8 },
  alertChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  alertChip: { borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  alertChipRed: { backgroundColor: '#FDEDEC' },
  alertChipOrange: { backgroundColor: '#FEF5E7' },
  alertChipAmber: { backgroundColor: '#FEF9E7' },
  alertChipText: { fontSize: 11, fontWeight: '700', color: '#C0392B' },
  ownerRow: { marginBottom: 10 },
  ownerHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  ownerName: { fontSize: 13, fontWeight: '600', color: '#2C3E50' },
  ownerCount: { fontSize: 12, color: '#7F8C8D' },
  bar: { height: 10, borderRadius: 5, backgroundColor: '#ECF0F1', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },
  ownerSub: { fontSize: 11, color: '#C0392B', marginTop: 2 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  filterChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: '#fff',
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  filterTextActive: { color: '#fff' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 10,
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  sectionCount: {
    fontSize: 11,
    fontWeight: '700',
    color: '#7F8C8D',
    backgroundColor: '#ECF0F1',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  empty: { textAlign: 'center', color: '#95A5A6', marginTop: 48, paddingHorizontal: 24 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
});
