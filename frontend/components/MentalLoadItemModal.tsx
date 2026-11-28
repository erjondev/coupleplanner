/**
 * Modale de création / édition d'un item de charge mentale.
 *
 * En création, deux modes :
 *  - « Bibliothèque » : la liste des suggestions (GET /catalog), ajout en un
 *    clic (les items déjà ajoutés sont marqués).
 *  - « Personnalisé » : formulaire complet (catégorie, type, paramètres selon
 *    le type, porteur).
 * En édition, le formulaire est pré-rempli avec l'item.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from './PlatformDateTimePicker';
import {
  createMentalLoadItem,
  getMentalLoadCatalog,
  updateMentalLoadItem,
} from '../lib/api';
import { notify } from '../lib/notify';
import { useAuth } from '../lib/auth-context';
import { COLORS } from '../lib/theme';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  ITEM_TYPE_META,
  ITEM_TYPE_ORDER,
} from '../lib/mentalLoad';
import {
  MentalLoadCatalogCategory,
  MentalLoadCatalogItem,
  MentalLoadCategory,
  MentalLoadItem,
  MentalLoadItemType,
  MentalLoadOwner,
} from '../types';

interface Props {
  /** Item à éditer, ou null pour une création. */
  item: MentalLoadItem | null;
  visible: boolean;
  onClose: () => void;
  /** Appelé après création/modification réussie (rafraîchit la liste). */
  onSaved: () => void;
}

type FormTab = 'library' | 'form';

/** Parse un entier saisi ; null si vide/invalide. */
const toInt = (s: string): number | null => {
  const v = parseInt(s.trim(), 10);
  return Number.isFinite(v) ? v : null;
};

export default function MentalLoadItemModal({ item, visible, onClose, onSaved }: Props) {
  const { user, partner } = useAuth();
  const isEdit = item !== null;

  // --- état onglet + bibliothèque ---
  const [tab, setTab] = useState<FormTab>('library');
  const [catalog, setCatalog] = useState<MentalLoadCatalogCategory[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);

  // --- état formulaire ---
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<MentalLoadCategory>('FOOD');
  const [type, setType] = useState<MentalLoadItemType>('RECURRING');
  const [frequencyDays, setFrequencyDays] = useState('7');
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [showDate, setShowDate] = useState(false);
  const [remindBeforeDays, setRemindBeforeDays] = useState('30');
  const [renewEveryDays, setRenewEveryDays] = useState('');
  const [quantity, setQuantity] = useState('');
  const [threshold, setThreshold] = useState('1');
  const [fullQuantity, setFullQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [owner, setOwner] = useState<MentalLoadOwner>('none');

  const [saving, setSaving] = useState(false);
  const [addingTitle, setAddingTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const { categories } = await getMentalLoadCatalog();
      setCatalog(categories);
    } catch {
      // la bibliothèque est facultative : on ignore l'erreur
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  // (Re)initialise le formulaire à chaque ouverture
  useEffect(() => {
    if (!visible) return;
    setError(null);
    setTab('library');
    if (item) {
      setTitle(item.title);
      setDescription(item.description ?? '');
      setCategory(item.category);
      setType(item.type);
      setFrequencyDays(item.frequencyDays ? String(item.frequencyDays) : '7');
      setDueDate(item.dueDate ? new Date(item.dueDate) : null);
      setRemindBeforeDays(item.remindBeforeDays ? String(item.remindBeforeDays) : '30');
      setRenewEveryDays(item.renewEveryDays ? String(item.renewEveryDays) : '');
      setQuantity(item.quantity != null ? String(item.quantity) : '');
      setThreshold(item.threshold != null ? String(item.threshold) : '1');
      setFullQuantity(item.fullQuantity != null ? String(item.fullQuantity) : '');
      setUnit(item.unit ?? '');
      setOwner(
        !item.ownerId ? 'none' : item.ownerId === user?.id ? 'me' : 'partner'
      );
    } else {
      setTitle('');
      setDescription('');
      setCategory('FOOD');
      setType('RECURRING');
      setFrequencyDays('7');
      setDueDate(null);
      setRemindBeforeDays('30');
      setRenewEveryDays('');
      setQuantity('');
      setThreshold('1');
      setFullQuantity('');
      setUnit('');
      setOwner('none');
      loadCatalog();
    }
  }, [visible, item, user?.id, loadCatalog]);

  /** Ajoute une suggestion de la bibliothèque en un clic. */
  const handleAddFromCatalog = async (cat: MentalLoadCategory, sug: MentalLoadCatalogItem) => {
    if (sug.alreadyAdded || addingTitle) return;
    setAddingTitle(sug.title);
    setError(null);
    try {
      await createMentalLoadItem({
        category: cat,
        type: sug.type,
        title: sug.title,
        description: sug.description ?? null,
        frequencyDays: sug.frequencyDays ?? null,
        remindBeforeDays: sug.remindBeforeDays ?? null,
        renewEveryDays: sug.renewEveryDays ?? null,
        quantity: sug.quantity ?? null,
        threshold: sug.threshold ?? null,
        fullQuantity: sug.fullQuantity ?? null,
        unit: sug.unit ?? null,
        owner: 'none',
      });
      await loadCatalog(); // reflète le marquage « Ajouté »
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de l’ajout');
    } finally {
      setAddingTitle(null);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Le titre est requis');
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      category,
      type,
      frequencyDays: type === 'RECURRING' ? toInt(frequencyDays) : null,
      dueDate: type === 'DEADLINE' && dueDate ? dueDate.toISOString() : null,
      remindBeforeDays: type === 'DEADLINE' ? toInt(remindBeforeDays) : null,
      renewEveryDays: type === 'DEADLINE' ? toInt(renewEveryDays) : null,
      quantity: type === 'STOCK' ? toInt(quantity) : null,
      threshold: type === 'STOCK' ? toInt(threshold) : null,
      fullQuantity: type === 'STOCK' ? toInt(fullQuantity) : null,
      unit: type === 'STOCK' ? unit.trim() || null : null,
      owner,
    };
    try {
      if (item) {
        await updateMentalLoadItem(item.id, payload);
      } else {
        await createMentalLoadItem(payload);
      }
      onClose();
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de l’enregistrement');
      setSaving(false);
    }
  };

  const ownerOptions: { value: MentalLoadOwner; label: string }[] = [
    { value: 'me', label: 'Moi' },
    { value: 'partner', label: partner?.name ?? 'Partenaire' },
    { value: 'none', label: 'Non assigné' },
  ];

  const dueLabel = dueDate
    ? dueDate.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
    : 'Choisir une date';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modal}>
          <Text style={styles.title}>{isEdit ? 'Modifier l’item' : 'Ajouter un item'}</Text>

          {/* En création : choix Bibliothèque / Personnalisé */}
          {!isEdit && (
            <View style={styles.tabs}>
              {(
                [
                  { value: 'library', label: 'Bibliothèque' },
                  { value: 'form', label: 'Personnalisé' },
                ] as { value: FormTab; label: string }[]
              ).map((t) => (
                <TouchableOpacity
                  key={t.value}
                  style={[styles.tab, tab === t.value && styles.tabActive]}
                  onPress={() => setTab(t.value)}
                >
                  <Text style={[styles.tabText, tab === t.value && styles.tabTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            {/* --- Bibliothèque de suggestions --- */}
            {!isEdit && tab === 'library' && (
              <View>
                <Text style={styles.hint}>
                  Les choses auxquelles un couple doit penser — ajoutez-les en un clic :
                </Text>
                {catalogLoading && <ActivityIndicator color={COLORS.primary} />}
                {catalog.map((c) => (
                  <View key={c.category} style={styles.catalogCat}>
                    <View style={styles.catalogCatHeader}>
                      <Ionicons name={CATEGORY_META[c.category].icon} size={14} color={CATEGORY_META[c.category].color} />
                      <Text style={styles.catalogCatLabel}>{c.label}</Text>
                    </View>
                    {c.items.map((sug) => {
                      const tm = ITEM_TYPE_META[sug.type];
                      return (
                        <View key={sug.title} style={styles.catalogRow}>
                          <View style={styles.catalogRowText}>
                            <Text style={styles.catalogTitle} numberOfLines={2}>
                              {sug.title}
                            </Text>
                            <Text style={[styles.catalogType, { color: tm.color }]}>{tm.label}</Text>
                          </View>
                          {sug.alreadyAdded ? (
                            <Text style={styles.addedLabel}>Ajouté</Text>
                          ) : (
                            <TouchableOpacity
                              style={styles.addBtn}
                              disabled={addingTitle === sug.title}
                              onPress={() => handleAddFromCatalog(c.category, sug)}
                            >
                              {addingTitle === sug.title ? (
                                <ActivityIndicator size="small" color="#fff" />
                              ) : (
                                <>
                                  <Ionicons name="add" size={14} color="#fff" />
                                  <Text style={styles.addBtnText}>Ajouter</Text>
                                </>
                              )}
                            </TouchableOpacity>
                          )}
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}

            {/* --- Formulaire --- */}
            {(isEdit || tab === 'form') && (
              <View>
                <Text style={styles.label}>Titre</Text>
                <TextInput
                  style={styles.input}
                  value={title}
                  onChangeText={setTitle}
                  placeholder="Ex : Sortir les poubelles"
                  placeholderTextColor="#999"
                />

                <Text style={styles.label}>Description</Text>
                <TextInput
                  style={[styles.input, styles.multiline]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Optionnel"
                  placeholderTextColor="#999"
                  multiline
                />

                <Text style={styles.label}>Catégorie</Text>
                <View style={styles.chips}>
                  {CATEGORY_ORDER.map((c) => {
                    const meta = CATEGORY_META[c];
                    const active = category === c;
                    return (
                      <TouchableOpacity
                        key={c}
                        style={[
                          styles.chip,
                          active && { backgroundColor: meta.color, borderColor: meta.color },
                        ]}
                        onPress={() => setCategory(c)}
                      >
                        <Ionicons
                          name={meta.icon}
                          size={13}
                          color={active ? '#fff' : meta.color}
                        />
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {meta.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.label}>Type</Text>
                <View style={styles.segments}>
                  {ITEM_TYPE_ORDER.map((t) => {
                    const meta = ITEM_TYPE_META[t];
                    const active = type === t;
                    return (
                      <TouchableOpacity
                        key={t}
                        style={[
                          styles.segment,
                          active && { backgroundColor: meta.color, borderColor: meta.color },
                        ]}
                        onPress={() => setType(t)}
                      >
                        <Ionicons
                          name={meta.icon}
                          size={13}
                          color={active ? '#fff' : meta.color}
                        />
                        <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                          {meta.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {type === 'RECURRING' && (
                  <>
                    <Text style={styles.label}>Fréquence (en jours)</Text>
                    <TextInput
                      style={styles.input}
                      value={frequencyDays}
                      onChangeText={setFrequencyDays}
                      keyboardType="number-pad"
                      placeholder="7"
                      placeholderTextColor="#999"
                    />
                  </>
                )}

                {type === 'DEADLINE' && (
                  <>
                    <Text style={styles.label}>Date d’échéance</Text>
                    <TouchableOpacity style={styles.dateField} onPress={() => setShowDate(true)}>
                      <Ionicons name="calendar-outline" size={18} color="#7F8C8D" />
                      <Text style={[styles.dateFieldText, !dueDate && styles.datePlaceholder]}>
                        {dueLabel}
                      </Text>
                    </TouchableOpacity>
                    {showDate && (
                      <DateTimePicker
                        value={dueDate ?? new Date()}
                        mode="date"
                        onValueChange={(_e, selected) => {
                          setShowDate(false);
                          if (selected) setDueDate(selected);
                        }}
                        onDismiss={() => setShowDate(false)}
                      />
                    )}
                    <Text style={styles.label}>Alerte (jours avant)</Text>
                    <TextInput
                      style={styles.input}
                      value={remindBeforeDays}
                      onChangeText={setRemindBeforeDays}
                      keyboardType="number-pad"
                      placeholder="30"
                      placeholderTextColor="#999"
                    />
                    <Text style={styles.label}>Renouvellement (jours, optionnel)</Text>
                    <TextInput
                      style={styles.input}
                      value={renewEveryDays}
                      onChangeText={setRenewEveryDays}
                      keyboardType="number-pad"
                      placeholder="365 pour un renouvellement annuel"
                      placeholderTextColor="#999"
                    />
                  </>
                )}

                {type === 'STOCK' && (
                  <>
                    <Text style={styles.label}>Quantité actuelle</Text>
                    <TextInput
                      style={styles.input}
                      value={quantity}
                      onChangeText={setQuantity}
                      keyboardType="number-pad"
                      placeholder="10"
                      placeholderTextColor="#999"
                    />
                    <View style={styles.twoCols}>
                      <View style={styles.col}>
                        <Text style={styles.label}>Seuil d’alerte</Text>
                        <TextInput
                          style={styles.input}
                          value={threshold}
                          onChangeText={setThreshold}
                          keyboardType="number-pad"
                          placeholder="1"
                          placeholderTextColor="#999"
                        />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>Plein (réappro)</Text>
                        <TextInput
                          style={styles.input}
                          value={fullQuantity}
                          onChangeText={setFullQuantity}
                          keyboardType="number-pad"
                          placeholder="30"
                          placeholderTextColor="#999"
                        />
                      </View>
                    </View>
                    <Text style={styles.label}>Unité</Text>
                    <TextInput
                      style={styles.input}
                      value={unit}
                      onChangeText={setUnit}
                      placeholder="rouleaux, dosettes…"
                      placeholderTextColor="#999"
                    />
                  </>
                )}

                <Text style={styles.label}>Qui en a la charge ?</Text>
                <View style={styles.segments}>
                  {ownerOptions.map((o) => (
                    <TouchableOpacity
                      key={o.value}
                      style={[styles.segment, owner === o.value && styles.segmentActive]}
                      onPress={() => setOwner(o.value)}
                    >
                      <Text
                        style={[styles.segmentText, owner === o.value && styles.segmentTextActive]}
                      >
                        {o.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {error && <Text style={styles.error}>{error}</Text>}
          </ScrollView>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
              <Text style={styles.secondaryText}>{isEdit || tab === 'form' ? 'Annuler' : 'Fermer'}</Text>
            </TouchableOpacity>
            {(isEdit || tab === 'form') && (
              <TouchableOpacity style={styles.primaryBtn} onPress={handleSave} disabled={saving}>
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryText}>{isEdit ? 'Enregistrer' : 'Créer'}</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modal: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    maxWidth: 560,
    width: '100%',
    maxHeight: '90%',
    alignSelf: 'center',
  },
  title: { fontSize: 20, fontWeight: '700', color: '#2C3E50', marginBottom: 10 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  tab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    alignItems: 'center',
  },
  tabActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { fontSize: 13, color: '#2C3E50', fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  body: { flexGrow: 0 },
  hint: { fontSize: 13, color: '#7F8C8D', marginBottom: 10 },
  catalogCat: { marginBottom: 12 },
  catalogCatHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  catalogCatLabel: { fontSize: 13, fontWeight: '700', color: '#2C3E50' },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F2F2',
  },
  catalogRowText: { flex: 1 },
  catalogTitle: { fontSize: 13, color: '#2C3E50', fontWeight: '500' },
  catalogType: { fontSize: 10, fontWeight: '700', marginTop: 1 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    minWidth: 74,
    justifyContent: 'center',
  },
  addBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  addedLabel: { fontSize: 11, color: '#27AE60', fontWeight: '700', paddingHorizontal: 8 },
  label: { fontSize: 13, fontWeight: '600', color: '#2C3E50', marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 10,
    padding: 10,
    fontSize: 15,
    color: '#2C3E50',
  },
  multiline: { minHeight: 56, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },
  chipText: { fontSize: 11, color: '#2C3E50', fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  segments: { flexDirection: 'row', gap: 6 },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },
  segmentActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  segmentText: { fontSize: 12, color: '#2C3E50', fontWeight: '600' },
  segmentTextActive: { color: '#fff' },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 10,
    padding: 11,
  },
  dateFieldText: { fontSize: 15, color: '#2C3E50', textTransform: 'capitalize' },
  datePlaceholder: { color: '#999', textTransform: 'none' },
  twoCols: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  primaryBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
  },
  primaryText: { color: '#fff', fontWeight: '600' },
  secondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
  },
  secondaryText: { color: '#2C3E50' },
  error: { color: '#C0392B', marginTop: 8 },
});
