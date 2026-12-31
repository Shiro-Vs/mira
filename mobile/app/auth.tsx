import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { supabase, isSupabaseConfigured } from '../src/lib/supabase';
import { useTheme } from '../src/context/ThemeContext';
import type { MiraTheme } from '../src/constants/theme';
import { MiraLogo } from '../src/components/MiraLogo';

export default function AuthScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeIn, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideUp, {
        toValue: 0,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeIn, slideUp]);

  const handleSubmit = async () => {
    if (!isSupabaseConfigured) {
      Alert.alert(
        'Falta configurar .env',
        'Copia mobile/.env.example a mobile/.env con tus credenciales de Supabase.'
      );
      return;
    }

    if (!email.trim() || !password.trim()) {
      Alert.alert('Campos requeridos', 'Ingresa tu correo y contraseña.');
      return;
    }

    if (mode === 'signup' && !displayName.trim()) {
      Alert.alert('Nombre requerido', 'Escribe cómo quieres aparecer en tus espacios.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { display_name: displayName.trim() },
          },
        });
        if (error) throw error;
        Alert.alert(
          '¡Bienvenido a Mira!',
          'Si tienes confirmación de correo activa en Supabase, revisa tu bandeja para entrar.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la autenticación';
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            style={[styles.inner, { opacity: fadeIn, transform: [{ translateY: slideUp }] }]}
          >
            {/* Identidad centrada */}
            <View style={styles.hero}>
              <MiraLogo size={78} />
              <Text style={styles.brand}>MIRA</Text>
              <Text style={styles.subtitle}>
                Comparte el día con tus personas favoritas
              </Text>
            </View>

            {!isSupabaseConfigured && (
              <View style={styles.warningBox}>
                <Text style={styles.warningText}>
                  Configura EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en mobile/.env.
                </Text>
              </View>
            )}

            {/* Tarjeta minimalista */}
            <View style={styles.card}>
              {/* Selector Entrar / Crear cuenta */}
              <View style={styles.tabs}>
                <TouchableOpacity
                  style={[styles.tab, mode === 'login' && styles.tabActive]}
                  onPress={() => setMode('login')}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>
                    Entrar
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.tab, mode === 'signup' && styles.tabActive]}
                  onPress={() => setMode('signup')}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>
                    Crear cuenta
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.fields}>
                {mode === 'signup' && (
                  <View style={styles.inputRow}>
                    <Ionicons name="person-outline" size={18} color={theme.colors.textMuted} />
                    <TextInput
                      style={styles.input}
                      placeholder="Tu nombre"
                      placeholderTextColor={theme.colors.textMuted}
                      value={displayName}
                      onChangeText={setDisplayName}
                      autoCapitalize="words"
                      returnKeyType="next"
                    />
                  </View>
                )}

                <View style={styles.inputRow}>
                  <Ionicons name="mail-outline" size={18} color={theme.colors.textMuted} />
                  <TextInput
                    style={styles.input}
                    placeholder="Correo electrónico"
                    placeholderTextColor={theme.colors.textMuted}
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    returnKeyType="next"
                  />
                </View>

                <View style={styles.inputRow}>
                  <Ionicons name="lock-closed-outline" size={18} color={theme.colors.textMuted} />
                  <TextInput
                    style={styles.input}
                    placeholder="Contraseña"
                    placeholderTextColor={theme.colors.textMuted}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleSubmit}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color={theme.colors.textMuted}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.button, submitting && styles.buttonDisabled]}
                onPress={handleSubmit}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color={theme.colors.onAccent} />
                ) : (
                  <>
                    <Text style={styles.buttonText}>
                      {mode === 'login' ? 'Entrar a Mira' : 'Crear mi cuenta'}
                    </Text>
                    <Ionicons name="arrow-forward" size={18} color={theme.colors.onAccent} />
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Pie discreto */}
            <View style={styles.footer}>
              <Ionicons name="sparkles-outline" size={14} color={theme.colors.highlight} />
              <Text style={styles.footerText}>Espacios privados de 2 a 4 personas</Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    safe: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    scroll: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: 24,
      paddingVertical: 32,
    },
    inner: {
      gap: 24,
    },
    hero: {
      alignItems: 'center',
      gap: 10,
    },
    brand: {
      color: theme.colors.text,
      fontSize: 28,
      fontFamily: theme.fonts.extrabold,
      letterSpacing: 6,
      paddingLeft: 6,
      marginTop: 4,
    },
    subtitle: {
      color: theme.colors.textMuted,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
      textAlign: 'center',
      lineHeight: 22,
    },
    warningBox: {
      backgroundColor: theme.colors.accentSoft,
      borderColor: theme.colors.accent,
      borderWidth: 1,
      borderRadius: theme.radius.md,
      padding: 12,
    },
    warningText: {
      color: theme.colors.text,
      fontSize: 12,
      fontFamily: theme.fonts.medium,
      lineHeight: 18,
    },
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 20,
      gap: 18,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    tabs: {
      flexDirection: 'row',
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      padding: 4,
      gap: 4,
    },
    tab: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: theme.radius.sm,
      alignItems: 'center',
    },
    tabActive: {
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    tabText: {
      color: theme.colors.textMuted,
      fontSize: 14,
      fontFamily: theme.fonts.semibold,
    },
    tabTextActive: {
      color: theme.colors.text,
    },
    fields: {
      gap: 12,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      paddingHorizontal: 14,
      height: 52,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    input: {
      flex: 1,
      color: theme.colors.text,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
    },
    button: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.colors.accent,
      borderRadius: theme.radius.md,
      paddingVertical: 15,
      marginTop: 2,
    },
    buttonDisabled: {
      opacity: 0.6,
    },
    buttonText: {
      color: theme.colors.onAccent,
      fontFamily: theme.fonts.bold,
      fontSize: 16,
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 6,
    },
    footerText: {
      color: theme.colors.textMuted,
      fontSize: 13,
      fontFamily: theme.fonts.medium,
    },
  });
