/**
 * Agenda partagé : vue mois + liste des événements du jour, avec filtre par
 * espace (Mon / Notre — l'onglet « Espaces » y a été fondu).
 * Fusionne mes événements privés, les événements communs, et les créneaux privés
 * du partenaire affichés « Occupé » (opacité garantie côté serveur).
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Calendar, LocaleConfig } from 'react-native-calendars';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { getCalendar, setEventOutcome } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { CalendarEvent, Event, EventOutcome } from '../../types';
import { notify } from '../../lib/notify';
import EditEventModal from '../../components/EditEventModal';
import EventOutcomeControls from '../../components/EventOutcomeControls';
import CreateEventModal from '../../components/CreateEventModal';
import VoiceModal from '../../components/VoiceModal';
import CalendarSyncModal from '../../components/CalendarSyncModal';
import { COLORS as PALETTE } from '../../lib/theme';
import { SIDEBAR_WIDTH, useIsWideWeb } from '../../lib/responsive';

const CONFLICT_COLOR = '#C0392B';

/** Deux créneaux se chevauchent-ils dans le temps ? */
function overlaps(a: CalendarEvent, b: CalendarEvent): boolean {
  const aStart = new Date(a.start).getTime();
  const aEnd = new Date(a.end ?? a.start).getTime();
  const bStart = new Date(b.start).getTime();
  const bEnd = new Date(b.end ?? b.start).getTime();
  return aStart < bEnd && aEnd > bStart;
}

// Localisation française du calendrier
LocaleConfig.locales.fr = {
  monthNames: [
    'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
  ],
  monthNamesShort: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  dayNames: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  dayNamesShort: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
  today: "Aujourd'hui",
};
LocaleConfig.defaultLocale = 'fr';

const COLORS: Record<CalendarEvent['visibility'], string> = {
  mine: PALETTE.primary,
  ours: '#27AE60',
  partner_busy: '#95A5A6',
};
const LABELS: Record<CalendarEvent['visibility'], string> = {
  mine: 'Mon Espace',
  ours: 'Notre Espace',
  partner_busy: 'Occupé',
};

/** Clé de jour locale 'YYYY-MM-DD' à partir d'une date ISO. */
function dayKey(iso: string): string {
  const d = new Date(iso);
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function todayKey(): string {
  return dayKey(new Date().toISOString());
}

export default function AgendaScreen() {
  const { user } = useAuth();
  const wideWeb = useIsWideWeb();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [selected, setSelected] = useState<string>(todayKey());
  const [month, setMonth] = useState<string>(todayKey().slice(0, 7)); // 'YYYY-MM'
  const [spaceFilter, setSpaceFilter] = useState<'all' | 'mine' | 'ours'>('all');
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Event | null>(null);
  const [creating, setCreating] = useState<string | null>(null); // jour cible du '+'
  const [syncOpen, setSyncOpen] = useState(false);
  const [micOpen, setMicOpen] = useState(false);

  const loadMonth = useCallback(async (ym: string) => {
    const [year, mon] = ym.split('-').map(Number);
    const from = new Date(year, mon - 1, 1, 0, 0, 0);
    const to = new Date(year, mon, 0, 23, 59, 59); // dernier jour du mois
    setLoading(true);
    try {
      const { events: data } = await getCalendar(from.toISOString(), to.toISOString());
      setEvents(data);
    } catch {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadMonth(month);
    }, [loadMonth, month])
  );

  // Jours en conflit : un événement commun chevauche un engagement privé du partenaire
  const conflictDays = useMemo(() => {
    const ours = events.filter((e) => e.visibility === 'ours');
    const busy = events.filter((e) => e.visibility === 'partner_busy');
    const days = new Set<string>();
    for (const o of ours) {
      for (const b of busy) {
        if (overlaps(o, b)) days.add(dayKey(o.start));
      }
    }
    return days;
  }, [events]);

  // Pastilles par jour (une par visibilité présente + rouge si conflit)
  const markedDates = useMemo(() => {
    const marks: Record<string, any> = {};
    for (const e of events) {
      const key = dayKey(e.start);
      if (!marks[key]) marks[key] = { dots: [] };
      const color = COLORS[e.visibility];
      if (!marks[key].dots.some((d: any) => d.color === color)) {
        marks[key].dots.push({ color });
      }
    }
    for (const key of conflictDays) {
      if (!marks[key]) marks[key] = { dots: [] };
      marks[key].dots.push({ key: 'conflict', color: CONFLICT_COLOR });
    }
    marks[selected] = { ...(marks[selected] || {}), selected: true, selectedColor: PALETTE.primary };
    return marks;
  }, [events, selected, conflictDays]);

  const dayEvents = useMemo(
    () =>
      events
        .filter((e) => dayKey(e.start) === selected)
        .filter((e) => spaceFilter === 'all' || e.visibility === spaceFilter)
        .sort((a, b) => a.start.localeCompare(b.start)),
    [events, selected, spaceFilter]
  );

  const openEdit = (e: CalendarEvent) => {
    if (e.visibility === 'partner_busy') return; // opaque, non éditable
    // Événement assigné au partenaire : consultable mais non modifiable.
    if (e.assignedTo !== null && e.assignedTo !== user?.id) return;
    const event: Event = {
      id: e.id,
      title: e.title,
      description: e.description,
      startDatetime: e.start,
      endDatetime: e.end,
      isAllDay: e.isAllDay,
      assignedTo: e.assignedTo,
      outcome: e.outcome,
      assignee: null,
    };
    setEditing(event);
  };

  /** Pose l'issue d'un événement (« Fait » / « Manqué » / retour à NONE). */
  const handleSetOutcome = async (e: CalendarEvent, outcome: EventOutcome) => {
    if (e.visibility === 'partner_busy') return;
    try {
      await setEventOutcome(e.id, outcome);
      await loadMonth(month);
    } catch (err) {
      notify('Échec', err instanceof Error ? err.message : undefined);
    }
  };

  const timeLabel = (e: CalendarEvent) => {
    const start = new Date(e.start);
    const end = e.end ? new Date(e.end) : null;
    if (e.isAllDay) {
      // Événement sur plusieurs jours ?
      if (end && dayKey(end.toISOString()) !== dayKey(e.start)) return 'Plusieurs jours';
      return 'Journée';
    }
    const fmt = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (end && dayKey(end.toISOString()) === dayKey(e.start)) return `${fmt(start)} – ${fmt(end)}`;
    return fmt(start);
  };

  return (
    <View style={[styles.container, wideWeb && { paddingLeft: SIDEBAR_WIDTH }]}>
      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentInner, Platform.OS === 'web' && styles.contentWeb]}
      >
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.syncBtn}
          onPress={() => setSyncOpen(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="sync-outline" size={16} color={PALETTE.primary} />
          <Text style={styles.syncBtnText}>Synchroniser mon agenda</Text>
        </TouchableOpacity>
      </View>
      <Calendar
        current={`${month}-01`}
        firstDay={1} // la semaine commence le lundi
        markingType="multi-dot"
        markedDates={markedDates}
        onDayPress={(d) => setSelected(d.dateString)}
        onMonthChange={(d) => setMonth(d.dateString.slice(0, 7))}
        theme={{
          todayTextColor: PALETTE.primary,
          arrowColor: PALETTE.primary,
          selectedDayBackgroundColor: PALETTE.primary,
        }}
      />

      {/* Légende */}
      <View style={styles.legend}>
        {(['mine', 'ours', 'partner_busy'] as const).map((v) => (
          <View key={v} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS[v] }]} />
            <Text style={styles.legendText}>{LABELS[v]}</Text>
          </View>
        ))}
      </View>

      {loading && <ActivityIndicator color={PALETTE.primary} style={{ marginTop: 8 }} />}

      {/* Filtre par espace (l'ancien onglet « Espaces » est fondu ici) */}
      <View style={styles.spaceFilter}>
        {(['all', 'mine', 'ours'] as const).map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.spaceChip, spaceFilter === f && styles.spaceChipActive]}
            onPress={() => setSpaceFilter(f)}
            activeOpacity={0.7}
          >
            <Text
              style={[styles.spaceChipText, spaceFilter === f && styles.spaceChipTextActive]}
            >
              {f === 'all' ? 'Tous' : LABELS[f]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.dayListContent}>
        {/* Bouton d'ajout au-dessus de la liste des événements du jour */}
        <TouchableOpacity
          style={styles.addEventBtn}
          onPress={() => setCreating(selected)}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.addEventText}>Ajouter un événement</Text>
        </TouchableOpacity>
        {conflictDays.has(selected) && (
          <View style={styles.conflictBanner}>
            <Ionicons name="warning-outline" size={18} color={CONFLICT_COLOR} />
            <Text style={styles.conflictText}>
              Conflit : un événement commun chevauche un engagement privé.
            </Text>
          </View>
        )}
        {dayEvents.length === 0 && !loading && (
          <Text style={styles.empty}>Aucun événement ce jour-là.</Text>
        )}
        {dayEvents.map((e) => {
          // Non éditable si créneau opaque du partenaire, ou événement assigné au partenaire.
          const editable =
            e.visibility !== 'partner_busy' &&
            (e.assignedTo === null || e.assignedTo === user?.id);
          return (
            <TouchableOpacity
              key={e.id}
              style={styles.eventRow}
              activeOpacity={editable ? 0.6 : 1}
              onPress={() => openEdit(e)}
            >
              <View style={[styles.eventBar, { backgroundColor: COLORS[e.visibility] }]} />
              <Text style={styles.eventTime}>{timeLabel(e)}</Text>
              <Text
                style={[styles.eventTitle, e.visibility === 'partner_busy' && styles.eventBusy]}
                numberOfLines={1}
              >
                {e.visibility === 'partner_busy' ? 'Occupé' : e.title}
              </Text>
              {e.visibility !== 'partner_busy' && (
                <EventOutcomeControls
                  outcome={e.outcome}
                  readOnly={!editable}
                  compact
                  onSet={(o) => handleSetOutcome(e, o)}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
      </ScrollView>

      {/* Bouton flottant : dictée vocale */}
      <TouchableOpacity
        style={[styles.fab, styles.fabMic]}
        onPress={() => setMicOpen(true)}
        activeOpacity={0.8}
      >
        <Ionicons name="mic" size={26} color="#fff" />
      </TouchableOpacity>

      <EditEventModal
        event={editing}
        onClose={() => setEditing(null)}
        onSaved={() => loadMonth(month)}
      />

      <CreateEventModal
        day={creating}
        onClose={() => setCreating(null)}
        onCreated={() => loadMonth(month)}
      />

      <VoiceModal visible={micOpen} onClose={() => setMicOpen(false)} onEventCreated={() => loadMonth(month)} />

      <CalendarSyncModal visible={syncOpen} onClose={() => setSyncOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.primaryLight },
  content: { flex: 1 },
  contentInner: { paddingBottom: 96 }, // laisse de la place sous le contenu pour les boutons flottants
  // Sur le web, on limite la largeur et on centre pour éviter un calendrier étiré.
  contentWeb: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingTop: 16 },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 8 },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: PALETTE.primaryBorder,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  syncBtnText: { fontSize: 13, fontWeight: '600', color: PALETTE.primary },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 10,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12, color: '#7F8C8D' },
  dayListContent: { padding: 16, paddingTop: 4 },
  addEventBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PALETTE.primary,
    borderRadius: 10,
    paddingVertical: 12,
    marginBottom: 12,
  },
  addEventText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  spaceFilter: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  spaceChip: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: PALETTE.primaryBorder,
    backgroundColor: '#fff',
  },
  spaceChipActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  spaceChipText: { fontSize: 13, fontWeight: '600', color: PALETTE.primary },
  spaceChipTextActive: { color: '#fff' },
  empty: { textAlign: 'center', color: '#95A5A6', marginTop: 32 },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  eventBar: { width: 4, height: 32, borderRadius: 2 },
  eventTime: { fontSize: 13, fontWeight: '600', color: '#7F8C8D', width: 64 },
  eventTitle: { fontSize: 15, color: '#2C3E50', flex: 1 },
  eventBusy: { fontStyle: 'italic', color: '#95A5A6' },
  conflictBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FDECEA',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  conflictText: { flex: 1, color: '#C0392B', fontSize: 13 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: PALETTE.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  fabMic: {
    right: 92,
    bottom: 24,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#3498DB',
  },
});
