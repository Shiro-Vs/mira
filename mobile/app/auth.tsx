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
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import Ionicons from '@expo/vector-icons/Ionicons';
import { supabase, isSupabaseConfigured } from '../src/lib/supabase';
import { useTheme } from '../src/context/ThemeContext';
import type { MiraTheme } from '../src/constants/theme';
import { MiraLogo } from '../src/components/MiraLogo';

WebBrowser.maybeCompleteAuthSession();

function extractParamsFromUrl(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const [, queryAndHash] = url.split('?');
  const [queryPart, hashPartFromQuery] = (queryAndHash ?? '').split('#');
  const hashPart = hashPartFromQuery ?? url.split('#')[1] ?? '';

  for (const segment of [queryPart, hashPart]) {
    if (!segment) continue;
    for (const pair of segment.split('&')) {
      const [k, v] = pair.split('=');
      if (k && v) {
        params[decodeURIComponent(k)] = decodeURIComponent(v);
      }
    }
  }
  return params;
}

export default function AuthScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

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

  const handleGoogleSignIn = async () => {
    if (!isSupabaseConfigured) {
      Alert.alert('Falta configurar .env', 'Configura tus claves de Supabase primero.');
      return;
    }

    setGoogleLoading(true);
    try {
      const redirectTo = Linking.createURL('auth/callback');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;
      if (!data?.url) throw new Error('No se obtuvo URL de autenticación con Google.');

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

      if (result.type === 'success' && result.url) {
        const params = extractParamsFromUrl(result.url);

        if (params.access_token && params.refresh_token) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: params.access_token,
            refresh_token: params.refresh_token,
          });
          if (sessionError) throw sessionError;
        } else if (params.code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
          if (exchangeError) throw exchangeError;
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión con Google. Verifica que Google esté activado en Supabase.';
      Alert.alert('Google Sign-In', msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const isBusy = submitting || googleLoading;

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

            <View style={styles.card}>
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
                style={[styles.button, isBusy && styles.buttonDisabled]}
                onPress={handleSubmit}
                disabled={isBusy}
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

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>o</Text>
                <View style={styles.dividerLine} />
              </View>

              <TouchableOpacity
                style={[styles.googleBtn, isBusy && styles.buttonDisabled]}
                onPress={handleGoogleSignIn}
                disabled={isBusy}
                activeOpacity={0.85}
              >
                {googleLoading ? (
                  <ActivityIndicator color={theme.colors.text} />
                ) : (
                  <>
                    <Ionicons name="logo-google" size={18} color={theme.colors.text} />
                    <Text style={styles.googleBtnText}>Continuar con Google</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.switchBtn}
              onPress={() => setMode((m) => (m === 'login' ? 'signup' : 'login'))}
              activeOpacity={0.7}
            >
              <Text style={styles.switchText}>
                {mode === 'login' ? '¿No tienes cuenta? ' : '¿Ya tienes cuenta? '}
                <Text style={styles.switchAccent}>
                  {mode === 'login' ? 'Crear cuenta' : 'Inicia sesión'}
                </Text>
              </Text>
            </TouchableOpacity>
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
      gap: 22,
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
      gap: 16,
      borderWidth: 1,
      borderColor: theme.colors.border,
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
    dividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: theme.colors.border,
    },
    dividerText: {
      color: theme.colors.textMuted,
      fontSize: 13,
      fontFamily: theme.fonts.medium,
    },
    googleBtn: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      paddingVertical: 14,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    googleBtnText: {
      color: theme.colors.text,
      fontFamily: theme.fonts.semibold,
      fontSize: 15,
    },
    switchBtn: {
      paddingVertical: 6,
      alignItems: 'center',
    },
    switchText: {
      color: theme.colors.textMuted,
      fontSize: 14,
      fontFamily: theme.fonts.regular,
    },
    switchAccent: {
      color: theme.colors.accent,
      fontFamily: theme.fonts.bold,
    },
  });
