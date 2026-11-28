import { Redirect, Tabs, useRouter } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../lib/auth-context';
import { COLORS } from '../../lib/theme';
import { useIsWideWeb } from '../../lib/responsive';
import AppTabBar from '../../components/AppTabBar';

/**
 * Navigation principale : accueil, l'onglet « Espaces » (qui regroupe les
 * 3 espaces du couple via des sous-onglets Mon/Notre/Son), agenda,
 * propositions et charge mentale — 5 onglets, tenables sur mobile.
 *  - Mobile / web étroit : onglets en bas + en-tête avec déconnexion.
 *  - Web large           : barre latérale (sidebar), en-tête masqué.
 */
export default function TabsLayout() {
  const { user, loading, signOut } = useAuth();
  const router = useRouter();
  const wideWeb = useIsWideWeb();

  // On attend la restauration de session avant de décider de rediriger
  if (loading) return null;
  if (!user) return <Redirect href="/login" />;

  const handleSignOut = async () => {
    await signOut();
    router.replace('/login');
  };

  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{
        // Sur web large, la déconnexion et le titre passent dans la sidebar.
        headerShown: !wideWeb,
        tabBarActiveTintColor: COLORS.primary,
        headerStyle: { backgroundColor: COLORS.primaryLight },
        headerTitleStyle: { fontWeight: '700' },
        headerRight: () => (
          <TouchableOpacity onPress={handleSignOut} style={{ marginRight: 16 }}>
            <Ionicons name="log-out-outline" size={24} color={COLORS.primary} />
          </TouchableOpacity>
        ),
      }}
    >
      <Tabs.Screen
        name="accueil"
        options={{
          title: 'Accueil',
          tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="espaces"
        options={{
          title: 'Espaces',
          tabBarIcon: ({ color, size }) => <Ionicons name="albums" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="propositions"
        options={{
          title: 'Propositions',
          tabBarIcon: ({ color, size }) => <Ionicons name="gift" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="agenda"
        options={{
          title: 'Agenda',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="charge-mentale"
        options={{
          title: 'Charge mentale',
          tabBarIcon: ({ color, size }) => <Ionicons name="bulb" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
