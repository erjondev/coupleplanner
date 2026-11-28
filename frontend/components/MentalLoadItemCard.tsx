/**
 * Carte d'un item de charge mentale : catégorie, type, échéance/urgence,
 * jauge de stock, porteur (cliquable pour réassigner) et actions
 * (valider, consommer, modifier, supprimer).
 */
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../lib/theme';
import { useAuth } from '../lib/auth-context';
import { CATEGORY_META, formatDue, formatFrequency, formatStock, ITEM_TYPE_META } from '../lib/mentalLoad';
import { MentalLoadItem } from '../types';

interface Props {
  item: MentalLoadItem;
  onComplete: (item: MentalLoadItem) => void;
  onConsume: (item: MentalLoadItem) => void;
  onCycleOwner: (item: MentalLoadItem) => void;
  onEdit: (item: MentalLoadItem) => void;
  onDelete: (item: MentalLoadItem) => void;
}

/** Libellé du porteur : « Moi », le prénom du partenaire, ou « Non assigné ». */
function ownerLabel(item: MentalLoadItem, myId: string | undefined): string {
  if (!item.ownerId) return 'Non assigné';
  return item.ownerId === myId ? 'Moi' : item.owner?.name ?? 'Partenaire';
}

export default function MentalLoadItemCard({
  item,
  onComplete,
  onConsume,
  onCycleOwner,
  onEdit,
  onDelete,
}: Props) {
  const { user } = useAuth();
  const cat = CATEGORY_META[item.category];
  const typeMeta = ITEM_TYPE_META[item.type];
  const due = formatDue(item);
  const stock = formatStock(item);
  const doneThisCycle = item.status === 'DONE' && !item.isOverdue && !item.isLowStock;

  // Jauge de stock : quantité / fullQuantity, avec repère du seuil
  const full = item.fullQuantity && item.fullQuantity > 0 ? item.fullQuantity : 10;
  const q = item.quantity ?? 0;
  const pct = Math.max(0, Math.min(1, q / full));
  const thPct = Math.max(0, Math.min(1, (item.threshold ?? 1) / full));

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.dot, { backgroundColor: cat.color }]} />
        <Text style={[styles.title, doneThisCycle && styles.titleDone]} numberOfLines={2}>
          {item.title}
        </Text>
        <View style={[styles.typeBadge, { backgroundColor: `${typeMeta.color}18` }]}>
          <Ionicons name={typeMeta.icon} size={11} color={typeMeta.color} />
          <Text style={[styles.typeBadgeText, { color: typeMeta.color }]}>{typeMeta.label}</Text>
        </View>
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.meta}>{cat.label}</Text>
        {item.type === 'RECURRING' && (
          <Text style={styles.meta}>· {formatFrequency(item.frequencyDays)}</Text>
        )}
        {due && <Text style={[styles.meta, { color: due.color, fontWeight: '600' }]}>{due.label}</Text>}
      </View>

      {item.description ? (
        <Text style={styles.description} numberOfLines={2}>
          {item.description}
        </Text>
      ) : null}

      {item.type === 'STOCK' && (
        <View style={styles.stockRow}>
          <View style={styles.stockBar}>
            <View
              style={[
                styles.stockFill,
                { width: `${pct * 100}%`, backgroundColor: item.isOutOfStock ? '#C0392B' : item.isLowStock ? '#E67E22' : COLORS.secondary },
              ]}
            />
            <View style={[styles.stockThreshold, { left: `${thPct * 100}%` }]} />
          </View>
          <Text
            style={[
              styles.stockLabel,
              { color: item.isOutOfStock ? '#C0392B' : item.isLowStock ? '#E67E22' : '#7F8C8D' },
            ]}
          >
            {item.isOutOfStock ? 'Rupture' : item.isLowStock ? 'Stock bas' : stock}
          </Text>
        </View>
      )}

      <View style={styles.actions}>
        <TouchableOpacity style={[styles.actionBtn, styles.completeBtn]} onPress={() => onComplete(item)}>
          <Ionicons name="checkmark" size={15} color="#fff" />
          <Text style={styles.completeText}>
            {item.type === 'STOCK' ? 'Réapprovisionner' : 'Fait'}
          </Text>
        </TouchableOpacity>

        {item.type === 'STOCK' && (
          <TouchableOpacity style={[styles.actionBtn, styles.consumeBtn]} onPress={() => onConsume(item)}>
            <Text style={styles.consumeText}>−1</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.ownerChip}
          onPress={() => onCycleOwner(item)}
          activeOpacity={0.7}
        >
          <Ionicons name="person" size={12} color={COLORS.primary} />
          <Text style={styles.ownerText}>{ownerLabel(item, user?.id)}</Text>
          <Ionicons name="swap-horizontal" size={11} color={COLORS.primary} />
        </TouchableOpacity>

        <View style={styles.iconActions}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => onEdit(item)}>
            <Ionicons name="create-outline" size={17} color="#3498DB" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => onDelete(item)}>
            <Ionicons name="trash-outline" size={17} color="#C0392B" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#EFEFEF',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  title: { flex: 1, fontSize: 14, fontWeight: '600', color: '#2C3E50' },
  titleDone: { textDecorationLine: 'line-through', color: '#95A5A6' },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  typeBadgeText: { fontSize: 10, fontWeight: '700' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  meta: { fontSize: 11, color: '#7F8C8D' },
  description: { fontSize: 12, color: '#7F8C8D', marginTop: 4 },
  stockRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  stockBar: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ECF0F1',
    overflow: 'hidden',
  },
  stockFill: { height: '100%', borderRadius: 4 },
  stockThreshold: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#C0392B',
  },
  stockLabel: { fontSize: 11, fontWeight: '600' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  completeBtn: { backgroundColor: '#27AE60' },
  completeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  consumeBtn: { borderWidth: 1, borderColor: '#F39C12' },
  consumeText: { color: '#F39C12', fontSize: 12, fontWeight: '700' },
  ownerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  ownerText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  iconActions: { marginLeft: 'auto', flexDirection: 'row', gap: 4 },
  iconBtn: { padding: 6 },
});
