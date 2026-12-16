/**
 * Page d'accueil ("Accueil") : ce qui est prévu aujourd'hui.
 *
 *  - En-tête de bienvenue + bannière d'invitation du partenaire.
 *  - Champ d'ajout rapide d'un événement / proposition (bouton micro pour la
 *    dictée vocale IA + bascule « proposer au partenaire »). Sans date saisie,
 *    l'événement tombe aujourd'hui en journée entière.
 *  - « Événements du jour » : événements datés aujourd'hui ou en retard,
 *    tous espaces confondus (tap = édition).
 *  - « Propositions » : propositions reçues (à accepter/refuser) et envoyées.
 *  - « Charge mentale du jour » : items en retard / à venir / stock bas
 *    (seul endroit avec des tâches à statut TODO/DONE).
 *
 * Sur grand écran (web large), les modules s'organisent en 3 colonnes :
 * ajout rapide + propositions | événements du jour | charge mentale du jour.
 *
 * Données fournies par GET /api/dashboard (une seule requête).
 */
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  completeMentalLoadItem,
  consumeMentalLoadStock,
  createEvent,
  getDashboard,
  setEventOutcome,
} from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { notify } from '../lib/notify';
import { COLORS } from '../lib/theme';
import { SIDEBAR_WIDTH, useIsWideWeb } from '../lib/responsive';
import { CATEGORY_META, formatDue, formatStock } from '../lib/mentalLoad';
import { CreateEventResponse, DashboardEvent, DashboardResponse, Event, EventOutcome, MentalLoadItem, Space } from '../types';
import EditEventModal from './EditEventModal';
import EventOutcomeControls from './EventOutcomeControls';
import InviteBanner from './InviteBanner';
import ProposalsSection from './ProposalsSection';
import VoiceModal from './VoiceModal';

/** Choix d'espace dans le formulaire d'ajout rapide. */
type SpaceChoice = 'PRIVATE' | 'SHARED' | 'SHARED_PARTNER';

const SPACE_OPTIONS: { value: SpaceChoice; label: string }[] = [
  { value: 'PRIVATE', label: 'Mon Espace' },
  { value: 'SHARED', label: 'Notre Espace' },
  { value: 'SHARED_PARTNER', label: 'Son Espace' },
];

const SPACE_BADGE: Record<Space, { label: string; color: string }> = {
  mine: { label: 'Mon Espace', color: '#3498DB' },
  ours: { label: 'Notre Espace', color: COLORS.primary },
  partner: { label: 'Son Espace', color: '#E67E22' },
};

/** Libellé horaire d'un événement du jour (l'issue « Fait »/« Manqué » prime sur « En retard »). */
function eventTimeLabel(event: DashboardEvent): { label: string; color: string } {
  if (event.outcome === 'DONE') return { label: 'Fait', color: '#27AE60' };
  if (event.outcome === 'MISSED') return { label: 'Manqué', color: '#95A5A6' };
  if (event.isOverdue) return { label: 'En retard', color: '#C0392B' };
  if (!event.startDatetime) return { label: "Aujourd'hui", color: '#7F8C8D' };
  if (event.isAllDay) return { label: "Aujourd'hui · journée", color: '#7F8C8D' };
  const fmt = (iso: string) =>
    new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const label =
    event.endDatetime &&
    new Date(event.endDatetime).toDateString() === new Date(event.startDatetime!).toDateString()
      ? `${fmt(event.startDatetime!)} – ${fmt(event.endDatetime)}`
      : fmt(event.startDatetime!);
  return { label: `Aujourd'hui · ${label}`, color: '#7F8C8D' };
}

/** Libellé du porteur d'un item de charge mentale. */
function ownerLabel(item: MentalLoadItem, myId: string | undefined): string {
  if (!item.ownerId) return 'Non assigné';
  return item.ownerId === myId ? 'Moi' : item.owner?.name ?? 'Partenaire';
}

export default function HomeScreen() {
  const { user, partner } = useAuth();
  const wideWeb = useIsWideWeb();

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Champ d'ajout rapide
  const [newTitle, setNewTitle] = useState('');
  const [space, setSpace] = useState<SpaceChoice>('SHARED');
  const [isProposal, setIsProposal] = useState(false);
  const [adding, setAdding] = useState(false);
  const [micOpen, setMicOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await getDashboard());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Recharge le tableau de bord à chaque fois que l'onglet devient actif
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  /** Ajout rapide : crée l'événement (ou la proposition) puis recharge.
   *  Sans date saisie, l'événement tombe aujourd'hui en journée entière. */
  const handleAdd = async () => {
    if (!newTitle.trim() || adding) return;
    setAdding(true);
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const result: CreateEventResponse = await createEvent({
        title: newTitle.trim(),
        environment_type: isProposal || space !== 'PRIVATE' ? 'SHARED' : 'PRIVATE',
        assign_to_partner: !isProposal && space === 'SHARED_PARTNER',
        is_proposal: isProposal,
        start_datetime: today.toISOString(),
        is_all_day: true,
      });
      setNewTitle('');
      setIsProposal(false);
      await load();
      if (isProposal) {
        notify('Proposition envoyée', result.message);
      } else if (result.has_conflict) {
        notify('Conflit d’agenda', result.message);
      } else {
        notify('Événement créé', `« ${result.event.title} » a été ajouté à aujourd'hui.`);
      }
    } catch (e) {
      notify('Échec de la création', e instanceof Error ? e.message : undefined);
    } finally {
      setAdding(false);
    }
  };

  /** Valide ("Fait") un item de charge mentale. */
  const handleCompleteItem = async (item: MentalLoadItem) => {
    try {
      await completeMentalLoadItem(item.id);
      await load();
    } catch (e) {
      notify('Échec', e instanceof Error ? e.message : undefined);
    }
  };

  /** Décrémente le stock d'un item de 1. */
  const handleConsumeItem = async (item: MentalLoadItem) => {
    try {
      await consumeMentalLoadStock(item.id);
      await load();
    } catch (e) {
      notify('Échec', e instanceof Error ? e.message : undefined);
    }
  };

  /** Pose l'issue d'un événement du jour (« Fait » / « Manqué » / retour à NONE). */
  const handleSetOutcome = async (event: DashboardEvent, outcome: EventOutcome) => {
    try {
      await setEventOutcome(event.id, outcome);
      await load();
    } catch (e) {
      notify('Échec', e instanceof Error ? e.message : undefined);
    }
  };

  const todayLabel = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const partnerSpaceBadge = partner
    ? { label: `Espace de ${partner.name}`, color: SPACE_BADGE.partner.color }
    : SPACE_BADGE.partner;

  const addCard = (
    <>
      {/* --- Ajout rapide d'un événement / proposition --- */}
      <View style={styles.card}>
        <View style={styles.addRow}>
          <TextInput
            style={styles.addInput}
            value={newTitle}
            onChangeText={setNewTitle}
            placeholder="Nouvel événement ou proposition…"
            placeholderTextColor="#999"
            onSubmitEditing={handleAdd}
            returnKeyType="done"
          />
          <TouchableOpacity
            style={styles.micBtn}
            onPress={() => setMicOpen(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="mic" size={20} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.addBtn, (!newTitle.trim() || adding) && styles.disabled]}
            onPress={handleAdd}
            disabled={adding || !newTitle.trim()}
          >
            {adding ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.addBtnText}>Ajouter</Text>
            )}
          </TouchableOpacity>
        </View>

        {!isProposal && (
          <View style={styles.segments}>
            {SPACE_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[styles.segment, space === opt.value && styles.segmentActive]}
                onPress={() => setSpace(opt.value)}
              >
                <Text
                  style={[styles.segmentText, space === opt.value && styles.segmentTextActive]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {partner && (
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Proposer à {partner.name}</Text>
            <Switch value={isProposal} onValueChange={setIsProposal} />
          </View>
        )}
      </View>
    </>
  );

  const proposalsBlock = (
    <>
      {/* --- Propositions --- */}
      <View style={styles.sectionHeader}>
        <Ionicons name="gift" size={18} color={COLORS.primary} />
        <Text style={styles.sectionTitle}>Propositions</Text>
      </View>
      <ProposalsSection />
    </>
  );

  const eventsBlock = (
    <>
      {/* --- Événements du jour --- */}
      <View style={[styles.sectionHeader, styles.sectionHeaderGap]}>
        <Ionicons name="calendar-outline" size={18} color={COLORS.primary} />
        <Text style={styles.sectionTitle}>Événements du jour</Text>
        {data && data.events.length > 0 && (
          <Text style={styles.sectionCount}>{data.events.length}</Text>
        )}
      </View>

      {data && data.events.length === 0 ? (
        <Text style={styles.empty}>Rien de prévu aujourd'hui, profitez-en !</Text>
      ) : (
        data?.events.map((event) => {
          const time = eventTimeLabel(event);
          const badge = event.space === 'partner' ? partnerSpaceBadge : SPACE_BADGE[event.space];
          // Événement assigné au partenaire : consultable mais issue non modifiable.
          const outcomeReadOnly = event.assignedTo !== null && event.assignedTo !== user?.id;
          return (
            <TouchableOpacity
              key={event.id}
              style={styles.taskRow}
              onPress={() => setEditingEvent(event)}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar" size={22} color={COLORS.primary} />
              <View style={styles.taskBody}>
                <Text style={styles.taskTitle} numberOfLines={2}>
                  {event.title}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={[styles.badge, { color: badge.color }]}>{badge.label}</Text>
                  <Text style={[styles.meta, { color: time.color, fontWeight: '600' }]}>
                    {time.label}
                  </Text>
                  {event.assignee && <Text style={styles.meta}>👤 {event.assignee.name}</Text>}
                </View>
              </View>
              <EventOutcomeControls
                outcome={event.outcome}
                readOnly={outcomeReadOnly}
                onSet={(o) => handleSetOutcome(event, o)}
              />
            </TouchableOpacity>
          );
        })
      )}
    </>
  );

  const mentalLoadBlock = (
    <>
      {/* --- Charge mentale du jour --- */}
      <View style={[styles.sectionHeader, styles.sectionHeaderGap]}>
        <Ionicons name="bulb" size={18} color={COLORS.primary} />
        <Text style={styles.sectionTitle}>Charge mentale du jour</Text>
        {data && data.mentalLoad.length > 0 && (
          <Text style={styles.sectionCount}>{data.mentalLoad.length}</Text>
        )}
      </View>

      {data && data.mentalLoad.length === 0 ? (
        <Text style={styles.empty}>Aucune charge urgente aujourd'hui.</Text>
      ) : (
        data?.mentalLoad.map((item) => {
          const cat = CATEGORY_META[item.category];
          const due = formatDue(item);
          const stock = formatStock(item);
          return (
            <View key={item.id} style={styles.mlRow}>
              <View style={styles.mlHeader}>
                <View style={[styles.dot, { backgroundColor: cat.color }]} />
                <Text style={styles.mlTitle} numberOfLines={2}>
                  {item.title}
                </Text>
                <View style={styles.ownerChip}>
                  <Ionicons name="person" size={11} color={COLORS.primary} />
                  <Text style={styles.ownerText}>{ownerLabel(item, user?.id)}</Text>
                </View>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.meta}>{cat.label}</Text>
                {due && (
                  <Text style={[styles.meta, { color: due.color, fontWeight: '600' }]}>
                    {due.label}
                  </Text>
                )}
                {stock && <Text style={styles.meta}>{stock}</Text>}
              </View>
              <View style={styles.mlActions}>
                <TouchableOpacity
                  style={[styles.mlBtn, styles.completeBtn]}
                  onPress={() => handleCompleteItem(item)}
                >
                  <Ionicons name="checkmark" size={14} color="#fff" />
                  <Text style={styles.completeText}>
                    {item.type === 'STOCK' ? 'Réapprovisionner' : 'Fait'}
                  </Text>
                </TouchableOpacity>
                {item.type === 'STOCK' && (
                  <TouchableOpacity
                    style={[styles.mlBtn, styles.consumeBtn]}
                    onPress={() => handleConsumeItem(item)}
                  >
                    <Text style={styles.consumeText}>−1</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })
      )}
    </>
  );

  if (loading && !data) {
    return (
      <View style={[styles.container, styles.center, wideWeb && { paddingLeft: SIDEBAR_WIDTH }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, wideWeb && { paddingLeft: SIDEBAR_WIDTH }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, wideWeb && styles.scrollWeb]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
      >
        <View style={[styles.content, wideWeb && styles.contentWeb]}>
          {/* --- En-tête de bienvenue --- */}
          <Text style={styles.welcome}>Bonjour {user?.name} !</Text>
          <Text style={styles.subtitle}>
            Voici ce qu'il faut faire aujourd'hui, {todayLabel}.
          </Text>

          <InviteBanner />

          {error && <Text style={styles.error}>{error}</Text>}

          {wideWeb ? (
            <View style={styles.columns}>
              <View style={styles.column}>
                {addCard}
                {proposalsBlock}
              </View>
              <View style={styles.column}>{eventsBlock}</View>
              <View style={styles.column}>{mentalLoadBlock}</View>
            </View>
          ) : (
            <>
              {addCard}
              {proposalsBlock}
              {eventsBlock}
              {mentalLoadBlock}
            </>
          )}
        </View>
      </ScrollView>

      <VoiceModal visible={micOpen} onClose={() => setMicOpen(false)} onEventCreated={load} />

      <EditEventModal
        event={editingEvent}
        onClose={() => setEditingEvent(null)}
        onSaved={load}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.primaryLight },
  center: { justifyContent: 'center' },
  scroll: { padding: 16, paddingBottom: 32 },
  scrollWeb: { padding: 24, paddingBottom: 48 },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  contentWeb: { maxWidth: '100%' },
  columns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
  welcome: { fontSize: 26, fontWeight: '700', color: '#2C3E50' },
  subtitle: { fontSize: 15, color: '#7F8C8D', marginTop: 4, marginBottom: 16, textTransform: 'capitalize' },
  error: { color: '#C0392B', textAlign: 'center', padding: 8 },

  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#EFEFEF',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  addRow: { flexDirection: 'row', gap: 8 },
  addInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: '#2C3E50',
  },
  micBtn: {
    width: 46,
    borderRadius: 10,
    backgroundColor: '#3498DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  disabled: { opacity: 0.5 },
  segments: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    alignItems: 'center',
  },
  segmentActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  segmentText: { fontSize: 13, color: '#2C3E50' },
  segmentTextActive: { color: '#fff', fontWeight: '600' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  switchLabel: { fontSize: 14, fontWeight: '600', color: '#2C3E50' },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  sectionHeaderGap: { marginTop: 8 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#2C3E50' },
  sectionCount: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  empty: { color: '#95A5A6', textAlign: 'center', paddingVertical: 16 },

  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 11,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#EFEFEF',
  },
  taskBody: { flex: 1 },
  taskTitle: { fontSize: 14, fontWeight: '600', color: '#2C3E50' },
  done: { textDecorationLine: 'line-through', color: '#95A5A6' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3, alignItems: 'center' },
  badge: { fontSize: 10, fontWeight: '700' },
  meta: { fontSize: 11, color: '#7F8C8D' },

  mlRow: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#EFEFEF',
  },
  mlHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  mlTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: '#2C3E50' },
  ownerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  ownerText: { fontSize: 11, fontWeight: '600', color: COLORS.primary },
  mlActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  mlBtn: {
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
});
