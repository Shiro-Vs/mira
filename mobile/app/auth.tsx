import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import Constants from 'expo-constants';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Path } from 'react-native-svg';
import { supabase, isSupabaseConfigured } from '../src/lib/supabase';
import { useTheme } from '../src/context/ThemeContext';
import { useToast } from '../src/context/ToastContext';
import { palette, type MiraTheme } from '../src/constants/theme';
import { MiraLogo } from '../src/components/MiraLogo';

WebBrowser.maybeCompleteAuthSession();

function GoogleColorIcon({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill={palette.googleBlue}
      />
      <Path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill={palette.googleGreen}
      />
      <Path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
        fill={palette.googleYellow}
      />
      <Path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill={palette.googleRed}
      />
    </Svg>
  );
}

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
  const { showToast } = useToast();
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
  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeIn, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideUp, {
        toValue: 0,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeIn, slideUp]);

  const handleSubmit = async () => {
    if (!isSupabaseConfigured) {
      showToast({
        type: 'warning',
        title: 'Falta configurar .env',
        message: 'Agrega tus credenciales de Supabase en mobile/.env.',
      });
      return;
    }

    if (!email.trim() || !password.trim()) {
      showToast({ type: 'warning', title: 'Campos requeridos', message: 'Ingresa tu correo y contraseña.' });
      return;
    }

    if (mode === 'signup' && !displayName.trim()) {
      showToast({
        type: 'warning',
        title: 'Nombre requerido',
        message: 'Escribe cómo quieres aparecer en tus espacios.',
      });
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
        showToast({
          type: 'success',
          title: '¡Bienvenido a Mira!',
          message: 'Tu cuenta fue creada correctamente.',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la autenticación';
      showToast({ type: 'error', title: 'No se pudo ingresar', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!isSupabaseConfigured) {
      showToast({ type: 'warning', title: 'Falta configurar .env', message: 'Configura tus claves de Supabase primero.' });
      return;
    }

    setGoogleLoading(true);
    try {
      const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
      const isExpoGo = Constants.appOwnership === 'expo';

      // En el APK compilado: usa la ventana nativa de selección de cuenta de Google (sin salir de la app)
      if (!isExpoGo && webClientId) {
        const { GoogleSignin, isSuccessResponse } = await import(
          '@react-native-google-signin/google-signin'
        );
        GoogleSignin.configure({ webClientId });
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        const response = await GoogleSignin.signIn();

        if (!isSuccessResponse(response)) {
          return;
        }

        const idToken = response.data.idToken;
        if (!idToken) {
          throw new Error('Google no devolvió un idToken válido.');
        }

        const { error: idTokenError } = await supabase.auth.signInWithIdToken({
          provider: 'google',
          token: idToken,
        });
        if (idTokenError) throw idTokenError;
        return;
      }

      // Fallback en Expo Go (donde los módulos nativos propios no están compilados)
      const redirectTo = Linking.createURL('auth/callback');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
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
          : 'No se pudo iniciar sesión con Google. Verifica tu configuración de Google en Supabase.';
      showToast({ type: 'error', title: 'Google Sign-In', message: msg });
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
              <MiraLogo size={80} />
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

            <View style={styles.form}>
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
                      onSubmitEditing={() => emailRef.current?.focus()}
                    />
                  </View>
                )}

                <View style={styles.inputRow}>
                  <Ionicons name="mail-outline" size={18} color={theme.colors.textMuted} />
                  <TextInput
                    ref={emailRef}
                    style={styles.input}
                    placeholder="Correo electrónico"
                    placeholderTextColor={theme.colors.textMuted}
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                </View>

                <View style={styles.inputRow}>
                  <Ionicons name="lock-closed-outline" size={18} color={theme.colors.textMuted} />
                  <TextInput
                    ref={passwordRef}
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
                  <Text style={styles.buttonText}>
                    {mode === 'login' ? 'Ingresar' : 'Crear cuenta'}
                  </Text>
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
                    <GoogleColorIcon size={20} />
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
      paddingHorizontal: 28,
      paddingVertical: 32,
    },
    inner: {
      gap: 28,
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
      borderRadius: theme.radius.md,
      padding: 12,
    },
    warningText: {
      color: theme.colors.text,
      fontSize: 12,
      fontFamily: theme.fonts.medium,
      lineHeight: 18,
    },
    form: {
      gap: 16,
    },
    fields: {
      gap: 12,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      paddingHorizontal: 16,
      height: 54,
    },
    input: {
      flex: 1,
      color: theme.colors.text,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
    },
    button: {
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: theme.colors.accent,
      borderRadius: theme.radius.md,
      height: 54,
      marginTop: 4,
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
      gap: 12,
      marginVertical: 2,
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
      height: 54,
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
