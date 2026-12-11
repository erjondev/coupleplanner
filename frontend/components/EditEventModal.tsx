/**
 * Modale d'édition d'un événement existant.
 * Édite le titre, la description et le créneau (date + journée entière + heure)
 * ; PATCH partiel. Un événement est toujours daté (pas de statut : les tâches
 * à faire vivent dans la charge mentale).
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
import { updateEvent } from '../lib/api';
import { notify } from '../lib/notify';
import { COLORS } from '../lib/theme';
import { Event, UpdateEventPayload } from '../types';

interface Props {
  /** Événement à éditer, ou null quand la modale est fermée. */
  event: Event | null;
  onClose: () => void;
  /** Appelé après sauvegarde réussie pour rafraîchir la liste. */
  onSaved: () => void;
}

export default function EditEventModal({ event, onClose, onSaved }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Date + journée entière + heure (un événement est toujours daté)
  const [date, setDate] = useState(new Date());
  const [isAllDay, setIsAllDay] = useState(true);
  const [showDate, setShowDate] = useState(false);
  const [showTime, setShowTime] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pré-remplit le formulaire à chaque ouverture (nouvel événement sélectionné)
  useEffect(() => {
    if (!event) return;
    setTitle(event.title);
    setDescription(event.description ?? '');
    setError(null);
    setShowDate(false);
    setShowTime(false);
    if (event.startDatetime) {
      setDate(new Date(event.startDatetime));
      setIsAllDay(event.isAllDay);
    } else {
      setDate(new Date());
      setIsAllDay(true);
    }
  }, [event]);

  const handleSave = async () => {
    if (!event) return;
    if (!title.trim()) {
      setError('Le titre est requis');
      return;
    }
    setLoading(true);
    setError(null);

    const payload: UpdateEventPayload = {
      title: title.trim(),
      description: description.trim() || null,
      start_datetime: date.toISOString(),
      end_datetime: null, // le backend dérive la fin (journée ou +1h)
      is_all_day: isAllDay,
    };

    try {
      const result = await updateEvent(event.id, payload);
      onClose();
      onSaved();
      if (result.has_conflict) notify('⚠️ Conflit d’agenda', result.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de la mise à jour');
      setLoading(false);
    }
  };

  const dateLabel = date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const timeLabel = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <Modal visible={event !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modal}>
          <Text style={styles.title}>✏️ Modifier l'événement</Text>

          <Text style={styles.label}>Titre</Text>
          <TextInput style={styles.input} value={title} onChangeText={setTitle} />

          <Text style={styles.label}>Description</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={description}
            onChangeText={setDescription}
            placeholder="Optionnel"
            placeholderTextColor="#999"
            multiline
          />

          {/* --- Date / heure --- */}
          <TouchableOpacity style={styles.dateField} onPress={() => setShowDate(true)}>
            <Ionicons name="calendar-outline" size={18} color="#7F8C8D" />
            <Text style={styles.dateFieldText}>{dateLabel}</Text>
          </TouchableOpacity>

          <View style={styles.switchRow}>
            <Text style={styles.label}>Journée entière</Text>
            <Switch value={isAllDay} onValueChange={setIsAllDay} />
          </View>

          {!isAllDay && (
            <TouchableOpacity style={styles.dateField} onPress={() => setShowTime(true)}>
              <Ionicons name="time-outline" size={18} color="#7F8C8D" />
              <Text style={styles.dateFieldText}>{timeLabel}</Text>
            </TouchableOpacity>
          )}

          {showDate && (
            <DateTimePicker
              value={date}
              mode="date"
              onValueChange={(_event, selected) => {
                setShowDate(false);
                const d = new Date(date);
                d.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
                setDate(d);
              }}
              onDismiss={() => setShowDate(false)}
            />
          )}
          {showTime && (
            <DateTimePicker
              value={date}
              mode="time"
              onValueChange={(_event, selected) => {
                setShowTime(false);
                const d = new Date(date);
                d.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
                setDate(d);
              }}
              onDismiss={() => setShowTime(false)}
            />
          )}

          {error && <Text style={styles.error}>{error}</Text>}

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
              <Text style={styles.secondaryText}>Annuler</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSave} disabled={loading}>
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>Enregistrer ✓</Text>
              )}
            </TouchableOpacity>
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
    padding: 24,
  },
  modal: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    gap: 8,
  },
  title: { fontSize: 20, fontWeight: '700', color: '#2C3E50', marginBottom: 4 },
  label: { fontSize: 13, fontWeight: '600', color: '#2C3E50', marginTop: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: '#2C3E50',
  },
  multiline: { minHeight: 64, textAlignVertical: 'top' },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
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
