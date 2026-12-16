/**
 * Contrôles d'issue d'un événement (« Fait » / « Manqué »).
 *
 * - outcome 'DONE'  -> pastille verte « Fait »
 * - outcome 'MISSED' -> pastille grise « Manqué »
 * - mode éditable : deux boutons ; celui actif est rempli, un second appui repasse à 'NONE'.
 * - mode lecture seule (événement assigné au partenaire) : pastille seule.
 */
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EventOutcome } from '../types';

const DONE_COLOR = '#27AE60';
const MISSED_COLOR = '#95A5A6';

interface Props {
  outcome: EventOutcome;
  /** Lecture seule : pas de boutons, juste la pastille si une issue est posée. */
  readOnly?: boolean;
  /** Boutons icônes seuls (lignes compactes de l'agenda). */
  compact?: boolean;
  onSet: (outcome: EventOutcome) => void;
}

export default function EventOutcomeControls({
  outcome,
  readOnly = false,
  compact = false,
  onSet,
}: Props) {
  if (readOnly) {
    if (outcome === 'DONE') return <Chip label="Fait" color={DONE_COLOR} compact={compact} />;
    if (outcome === 'MISSED') return <Chip label="Manqué" color={MISSED_COLOR} compact={compact} />;
    return null;
  }

  const toggle = (value: EventOutcome) => onSet(outcome === value ? 'NONE' : value);

  if (compact) {
    return (
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.iconBtn, outcome === 'DONE' && { backgroundColor: DONE_COLOR, borderColor: DONE_COLOR }]}
          onPress={() => toggle('DONE')}
          accessibilityLabel="Marquer fait"
        >
          <Ionicons name="checkmark" size={16} color={outcome === 'DONE' ? '#fff' : DONE_COLOR} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.iconBtn, outcome === 'MISSED' && { backgroundColor: MISSED_COLOR, borderColor: MISSED_COLOR }]}
          onPress={() => toggle('MISSED')}
          accessibilityLabel="Marquer manqué"
        >
          <Ionicons name="close" size={16} color={outcome === 'MISSED' ? '#fff' : MISSED_COLOR} />
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <TouchableOpacity
        style={[styles.btn, outcome === 'DONE' && { backgroundColor: DONE_COLOR, borderColor: DONE_COLOR }]}
        onPress={() => toggle('DONE')}
      >
        <Ionicons name="checkmark" size={14} color={outcome === 'DONE' ? '#fff' : DONE_COLOR} />
        <Text style={[styles.btnText, { color: DONE_COLOR }, outcome === 'DONE' && styles.btnTextActive]}>
          Fait
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.btn, outcome === 'MISSED' && { backgroundColor: MISSED_COLOR, borderColor: MISSED_COLOR }]}
        onPress={() => toggle('MISSED')}
      >
        <Ionicons name="close" size={14} color={outcome === 'MISSED' ? '#fff' : MISSED_COLOR} />
        <Text style={[styles.btnText, { color: MISSED_COLOR }, outcome === 'MISSED' && styles.btnTextActive]}>
          Manqué
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function Chip({ label, color, compact }: { label: string; color: string; compact: boolean }) {
  return (
    <View style={[styles.chip, { borderColor: color }, compact && styles.chipCompact]}>
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    backgroundColor: '#fff',
  },
  btnText: { fontSize: 12, fontWeight: '700' },
  btnTextActive: { color: '#fff' },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 9,
    backgroundColor: '#fff',
  },
  chipCompact: { paddingVertical: 2, paddingHorizontal: 7 },
  chipText: { fontSize: 11, fontWeight: '700' },
});
