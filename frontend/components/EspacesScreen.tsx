/**
 * Onglet « Espaces » : regroupe les 3 espaces du couple (Mon / Notre / Son)
 * derrière un sélecteur de sous-onglets, pour ne pas surcharger le menu
 * principal (surtout sur mobile : 5 onglets au lieu de 7).
 *
 * Le contenu de chaque sous-onglet est rendu par SpaceScreen (liste +
 * bouton micro + modales), qui recharge ses tâches quand la prop `space`
 * change (son useFocusEffect dépend de `space`).
 */
import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../lib/auth-context';
import { COLORS } from '../lib/theme';
import { SIDEBAR_WIDTH, useIsWideWeb } from '../lib/responsive';
import { Space } from '../types';
import SpaceScreen from './SpaceScreen';

type IconName = keyof typeof Ionicons.glyphMap;

/** Message affiché quand un espace est vide. */
const EMPTY_LABELS: Record<Space, string> = {
  mine: 'Aucune tâche privée. Dictez-en une avec le micro !',
  ours: 'Aucune tâche commune pour le moment.',
  partner: 'Aucune tâche assignée à votre partenaire.',
};

export default function EspacesScreen() {
  const { partner } = useAuth();
  const wideWeb = useIsWideWeb();
  const [space, setSpace] = useState<Space>('ours');

  const tabs: { value: Space; label: string; icon: IconName }[] = [
    { value: 'mine', label: 'Mon Espace', icon: 'person' },
    { value: 'ours', label: 'Notre Espace', icon: 'heart' },
    {
      value: 'partner',
      label: partner ? `Chez ${partner.name}` : 'Son Espace',
      icon: 'people',
    },
  ];

  return (
    <View style={[styles.container, wideWeb && { paddingLeft: SIDEBAR_WIDTH }]}>
      {/* Sous-onglets de switch entre les 3 espaces */}
      <View style={styles.tabBar}>
        {tabs.map((t) => {
          const active = space === t.value;
          return (
            <TouchableOpacity
              key={t.value}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => setSpace(t.value)}
              activeOpacity={0.7}
            >
              <Ionicons name={t.icon} size={16} color={active ? '#fff' : COLORS.primary} />
              <Text
                style={[styles.tabText, active && styles.tabTextActive]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <SpaceScreen space={space} emptyLabel={EMPTY_LABELS[space]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.primaryLight },
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: '#fff',
  },
  tabActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  tabTextActive: { color: '#fff' },
});
