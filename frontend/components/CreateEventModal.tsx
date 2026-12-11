/**
 * Création rapide d'un événement, avec une date pré-remplie
 * (utilisé depuis l'agenda : « + » sur un jour sélectionné).
 */
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker from './PlatformDateTimePicker';
import { Ionicons } from '@expo/vector-icons';
import { createEvent } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { notify } from '../lib/notify';
import { COLORS } from '../lib/theme';

type SpaceChoice = 'PRIVATE' | 'SHARED' | 'SHARED_PARTNER';

const SPACE_OPTIONS: { value: SpaceChoice; label: string }[] = [
  { value: 'PRIVATE', label: 'Mon Espace' },
  { value: 'SHARED', label: 'Notre Espace' },
  { value: 'SHARED_PARTNER', label: 'Son Espace' },
];

interface Props {
  /** Jour cible 'YYYY-MM-DD' (pré-rempli depuis le calendrier, modifiable) ; null quand la modale est fermée. */
  day: string | null;
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateEventModal({ day, onClose, onCreated }: Props) {
  const { partner } = useAuth();
  const [title, setTitle] = useState('');
  const [space, setSpace] = useState<SpaceChoice>('SHARED');
  // Proposition : l'activité est soumise au partenaire et n'entre dans l'agenda
  // qu'après validation. Force l'espace commun (SHARED).
  const [isProposal, setIsProposal] = useState(false);
  const [isAllDay, setIsAllDay] = useState(true);
  const [date, setDate] = useState(new Date()); // jour de l'événement (modifiable)
  const [endDate, setEndDate] = useState(new Date()); // dernier jour (événement sur plusieurs jours)
  const [time, setTime] = useState({ h: 9, m: 0 });
  const [endTime, setEndTime] = useState({ h: 10, m: 0 });
  const [showDate, setShowDate] = useState(false);
  const [showEndDate, setShowEndDate] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [showEndTime, setShowEndTime] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (day) {
      setTitle('');
      setSpace('SHARED');
      setIsProposal(false);
      setIsAllDay(true);
      // Pré-rempli avec le jour sélectionné sur le calendrier
      const [y, mo, d] = day.split('-').map(Number);
      const initial = new Date(y, mo - 1, d, 12, 0, 0);
      setDate(initial);
      setEndDate(initial);
      setTime({ h: 9, m: 0 });
      setEndTime({ h: 10, m: 0 });
      setShowDate(false);
      setShowEndDate(false);
      setShowTime(false);
      setShowEndTime(false);
      setError(null);
    }
  }, [day]);

  /** Bascule journée entière : ajuste la fin par défaut (même jour / +1h). */
  const handleAllDayToggle = (value: boolean) => {
    setIsAllDay(value);
    if (value) {
      setEndDate(new Date(date));
    } else {
      setEndTime({ h: time.h + 1, m: time.m });
    }
  };

  const handleCreate = async () => {
    if (!day) return;
    if (!title.trim()) {
      setError('Le titre est requis');
      return;
    }
    // Construit le créneau à partir du jour + heures choisies
    const start = new Date(date);
    start.setHours(isAllDay ? 0 : time.h, isAllDay ? 0 : time.m, 0, 0);
    const end = new Date(isAllDay ? endDate : date);
    if (isAllDay) {
      end.setHours(23, 59, 59, 999);
    } else {
      end.setHours(endTime.h, endTime.m, 0, 0);
      if (end <= start) {
        setError('L’heure de fin doit être après l’heure de début');
        return;
      }
    }

    setLoading(true);
    setError(null);
    try {
      const result = await createEvent({
        title: title.trim(),
        environment_type: isProposal || space !== 'PRIVATE' ? 'SHARED' : 'PRIVATE',
        assign_to_partner: !isProposal && space === 'SHARED_PARTNER',
        is_proposal: isProposal,
        start_datetime: start.toISOString(),
        end_datetime: end.toISOString(),
        is_all_day: isAllDay,
      });
      onClose();
      onCreated();
      if (isProposal) {
        notify('📨 Proposition envoyée', result.message);
      } else if (result.has_conflict) {
        notify('⚠️ Conflit d’agenda', result.message);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de la création');
      setLoading(false);
    }
  };

  const dateLabel = date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const endDateLabel = endDate.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const timeLabel = `${`${time.h}`.padStart(2, '0')}:${`${time.m}`.padStart(2, '0')}`;
  const endTimeLabel = `${`${endTime.h}`.padStart(2, '0')}:${`${endTime.m}`.padStart(2, '0')}`;

  return (
    <Modal visible={day !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modal}>
          <Text style={styles.title}>➕ Nouvel événement</Text>

          {/* Date : pré-remplie avec le jour du calendrier, modifiable */}
          <TouchableOpacity style={styles.dateField} onPress={() => setShowDate(true)}>
            <Ionicons name="calendar-outline" size={18} color="#7F8C8D" />
            <Text style={styles.dateFieldText}>{dateLabel}</Text>
          </TouchableOpacity>
          {showDate && (
            <DateTimePicker
              value={date}
              mode="date"
              onValueChange={(_e, selected) => {
                setShowDate(false);
                const d = new Date(date);
                d.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
                setDate(d);
              }}
              onDismiss={() => setShowDate(false)}
            />
          )}

          <Text style={styles.label}>Titre</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Ex : Rendez-vous médecin"
            placeholderTextColor="#999"
            autoFocus
          />

          {!isProposal && (
            <>
              <Text style={styles.label}>Espace</Text>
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
            </>
          )}

          {/* Proposition : soumettre l'activité au partenaire (seulement en couple) */}
          {partner && (
            <>
              <View style={styles.switchRow}>
                <Text style={styles.label}>Proposer à {partner.name}</Text>
                <Switch value={isProposal} onValueChange={setIsProposal} />
              </View>
              {isProposal && (
                <Text style={styles.hint}>
                  L'activité rejoindra l'agenda une fois validée par {partner.name}.
                </Text>
              )}
            </>
          )}

          <View style={styles.switchRow}>
            <Text style={styles.label}>Journée entière</Text>
            <Switch value={isAllDay} onValueChange={handleAllDayToggle} />
          </View>

          {isAllDay ? (
            <>
              {/* Événement sur plusieurs jours : choix du dernier jour inclus */}
              <Text style={styles.label}>Jusqu'au</Text>
              <TouchableOpacity style={styles.dateField} onPress={() => setShowEndDate(true)}>
                <Ionicons name="calendar-outline" size={18} color="#7F8C8D" />
                <Text style={styles.dateFieldText}>{endDateLabel}</Text>
              </TouchableOpacity>
              {showEndDate && (
                <DateTimePicker
                  value={endDate}
                  mode="date"
                  onValueChange={(_e, selected) => {
                    setShowEndDate(false);
                    const d = new Date(endDate);
                    d.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
                    if (d < new Date(date.getFullYear(), date.getMonth(), date.getDate())) {
                      setError('La date de fin doit être après la date de début');
                      return;
                    }
                    setEndDate(d);
                    setError(null);
                  }}
                  onDismiss={() => setShowEndDate(false)}
                />
              )}
            </>
          ) : (
            <>
              {/* Événement horaire : heure de début puis heure de fin */}
              <Text style={styles.label}>Début</Text>
              <TouchableOpacity style={styles.dateField} onPress={() => setShowTime(true)}>
                <Ionicons name="time-outline" size={18} color="#7F8C8D" />
                <Text style={styles.dateFieldText}>{timeLabel}</Text>
              </TouchableOpacity>
              {showTime && (
                <DateTimePicker
                  value={new Date(2020, 0, 1, time.h, time.m)}
                  mode="time"
                  onValueChange={(_e, selected) => {
                    setShowTime(false);
                    setTime({ h: selected.getHours(), m: selected.getMinutes() });
                  }}
                  onDismiss={() => setShowTime(false)}
                />
              )}

              <Text style={styles.label}>Fin</Text>
              <TouchableOpacity style={styles.dateField} onPress={() => setShowEndTime(true)}>
                <Ionicons name="time-outline" size={18} color="#7F8C8D" />
                <Text style={styles.dateFieldText}>{endTimeLabel}</Text>
              </TouchableOpacity>
              {showEndTime && (
                <DateTimePicker
                  value={new Date(2020, 0, 1, endTime.h, endTime.m)}
                  mode="time"
                  onValueChange={(_e, selected) => {
                    setShowEndTime(false);
                    setEndTime({ h: selected.getHours(), m: selected.getMinutes() });
                  }}
                  onDismiss={() => setShowEndTime(false)}
                />
              )}
            </>
          )}

          {error && <Text style={styles.error}>{error}</Text>}

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
              <Text style={styles.secondaryText}>Annuler</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleCreate} disabled={loading}>
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>Créer ✓</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 },
  modal: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    gap: 8,
  },
  title: { fontSize: 20, fontWeight: '700', color: '#2C3E50' },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 10,
    padding: 12,
  },
  dateFieldText: { fontSize: 15, color: '#2C3E50', textTransform: 'capitalize' },
  label: { fontSize: 13, fontWeight: '600', color: '#2C3E50', marginTop: 6 },
  input: { borderWidth: 1, borderColor: '#E5E5E5', borderRadius: 10, padding: 12, fontSize: 16, color: '#2C3E50' },
  segments: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    alignItems: 'center',
  },
  segmentActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  segmentText: { fontSize: 13, color: '#2C3E50' },
  segmentTextActive: { color: '#fff', fontWeight: '600' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hint: { fontSize: 12, color: '#7F8C8D', fontStyle: 'italic', marginTop: 2 },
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
  error: { color: '#C0392B', marginTop: 4 },
});
