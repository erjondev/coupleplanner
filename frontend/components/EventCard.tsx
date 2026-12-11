/**
 * Carte d'un événement de l'agenda (sans statut : un événement est daté, on ne
 * le "fait" pas — c'est la charge mentale qui gère les tâches à faire).
 * Tap / swipe → Modifier ; swipe arrière → Supprimer.
 */
import React, { useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
// Touchables importées de gesture-handler (et non de react-native) : requis pour que
// les onPress soient bien reçus sur le web quand elles sont imbriquées dans un Swipeable.
import { Swipeable, TouchableOpacity } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../lib/theme';
import { Event } from '../types';

function formatDate(event: Event): string | null {
  if (!event.startDatetime) return null;
  const start = new Date(event.startDatetime);
  const day = start.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  if (event.isAllDay) return `${day} · journée`;
  const time = start.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${day} · ${time}`;
}

interface Props {
  event: Event;
  /** Événement assigné au partenaire : consultable mais non modifiable. */
  readOnly?: boolean;
  /** Ouvre l'édition (tap ou swipe → Modifier). */
  onEdit: (event: Event) => void;
  /** Supprime l'événement (swipe arrière → Supprimer). */
  onDelete: (event: Event) => void;
}

export default function EventCard({ event, readOnly = false, onEdit, onDelete }: Props) {
  const date = formatDate(event);
  const swipeRef = useRef<Swipeable>(null);

  // --- Variante WEB : carte à coins arrondis avec boutons visibles en bas
  // (le swipe est peu naturel à la souris) + effets de survol.
  if (Platform.OS === 'web') {
    return (
      <Pressable
        style={({ hovered }: any) => [styles.webCard, hovered && styles.webCardHover]}
        onPress={() => !readOnly && onEdit(event)}
      >
        <View style={styles.webHeader}>
          <View style={[styles.webDot, { backgroundColor: COLORS.primary }]} />
          <Text style={styles.webTitle} numberOfLines={2}>
            {event.title}
          </Text>
        </View>

        <View style={styles.metaRow}>
          {date && <Text style={styles.date}>{date}</Text>}
          {event.assignee && <Text style={styles.assignee}>👤 {event.assignee.name}</Text>}
        </View>

        {readOnly ? (
          <Text style={[styles.readOnly, styles.webFooter]}>🔒 Lecture seule</Text>
        ) : (
          <View style={styles.webFooter}>
            <View style={styles.webIconGroup}>
              <WebIconBtn color="#3498DB" icon="create-outline" onPress={() => onEdit(event)} />
              <WebIconBtn color="#C0392B" icon="trash-outline" onPress={() => onDelete(event)} />
            </View>
          </View>
        )}
      </Pressable>
    );
  }

  const renderRightActions = () => (
    <TouchableOpacity
      style={styles.editAction}
      onPress={() => {
        swipeRef.current?.close();
        onEdit(event);
      }}
    >
      <Ionicons name="create-outline" size={22} color="#fff" />
      <Text style={styles.actionText}>Modifier</Text>
    </TouchableOpacity>
  );

  // Swipe vers la droite (action à gauche de la carte) : Supprimer.
  const renderLeftActions = () => (
    <TouchableOpacity
      style={styles.deleteAction}
      onPress={() => {
        swipeRef.current?.close();
        onDelete(event);
      }}
    >
      <Ionicons name="trash-outline" size={22} color="#fff" />
      <Text style={styles.actionText}>Supprimer</Text>
    </TouchableOpacity>
  );

  return (
    <Swipeable
      ref={swipeRef}
      // En lecture seule : aucune action de swipe (ni modifier ni supprimer).
      renderRightActions={readOnly ? undefined : renderRightActions}
      renderLeftActions={readOnly ? undefined : renderLeftActions}
      overshootRight={false}
      overshootLeft={false}
      containerStyle={styles.swipeContainer}
    >
      <TouchableOpacity
        style={styles.card}
        onPress={() => onEdit(event)}
        activeOpacity={readOnly ? 1 : 0.7}
        disabled={readOnly}
      >
        <View style={[styles.statusDot, { backgroundColor: COLORS.primary }]} />
        <View style={styles.content}>
          <Text style={styles.title} numberOfLines={2}>
            {event.title}
          </Text>
          <View style={styles.metaRow}>
            {date && <Text style={styles.date}>{date}</Text>}
            {event.assignee && <Text style={styles.assignee}>👤 {event.assignee.name}</Text>}
            {readOnly && <Text style={styles.readOnly}>🔒 Lecture seule</Text>}
          </View>
        </View>
      </TouchableOpacity>
    </Swipeable>
  );
}

/** Bouton icône (modifier / supprimer) sur le web. */
function WebIconBtn({
  color,
  icon,
  onPress,
}: {
  color: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered }: any) => [styles.iconBtn, hovered && { backgroundColor: color }]}
    >
      {({ hovered }: any) => (
        <Ionicons name={icon} size={18} color={hovered ? '#fff' : color} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  swipeContainer: {
    marginBottom: 8,
    borderRadius: 10,
    overflow: 'hidden', // pour que l'action révélée respecte les coins arrondis
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 11,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  editAction: {
    backgroundColor: '#3498DB',
    justifyContent: 'center',
    alignItems: 'center',
    width: 72,
    gap: 2,
  },
  deleteAction: {
    backgroundColor: '#C0392B',
    justifyContent: 'center',
    alignItems: 'center',
    width: 72,
    gap: 2,
  },
  actionText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  statusDot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  content: { flex: 1 },
  title: { fontSize: 13, fontWeight: '600', color: '#2C3E50' },
  metaRow: { flexDirection: 'row', gap: 8, marginTop: 3, flexWrap: 'wrap' },
  date: { fontSize: 10, color: '#7F8C8D' },
  assignee: { fontSize: 10, color: '#7F8C8D' },
  readOnly: { fontSize: 10, color: '#95A5A6', fontStyle: 'italic' },

  // --- Variante web (carte + boutons visibles) ---
  webCard: {
    flex: 1,
    minHeight: 110,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECECEC',
    padding: 16,
    gap: 8,
    cursor: 'pointer',
  },
  webCardHover: {
    borderColor: COLORS.secondary,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    transform: [{ translateY: -2 }],
  },
  webHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  webDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  webTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: '#2C3E50' },
  webFooter: {
    marginTop: 'auto',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  webIconGroup: { flexDirection: 'row', gap: 6 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ECECEC',
    cursor: 'pointer',
  },
});
