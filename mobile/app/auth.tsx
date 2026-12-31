import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase, isSupabaseConfigured } from '../src/lib/supabase';
import { useTheme } from '../src/context/ThemeContext';
import type { MiraTheme } from '../src/constants/theme';

export default function AuthScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
          'Cuenta creada',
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
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Image
              source={require('../assets/images/mira-logo-transparent.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={styles.brand}>mira</Text>
          </View>
          <Text style={styles.subtitle}>
            Momentos cotidianos con tus personas favoritas (2 a 4 por espacio).
          </Text>
        </View>

        {!isSupabaseConfigured && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              Configura EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en mobile/.env para iniciar sesión.
            </Text>
          </View>
        )}

        <View style={styles.card}>
          {mode === 'signup' && (
            <TextInput
              style={styles.input}
              placeholder="Tu nombre"
              placeholderTextColor={theme.colors.textMuted}
              value={displayName}
              onChangeText={setDisplayName}
              autoCapitalize="words"
            />
          )}

          <TextInput
            style={styles.input}
            placeholder="Correo electrónico"
            placeholderTextColor={theme.colors.textMuted}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <TextInput
            style={styles.input}
            placeholder="Contraseña"
            placeholderTextColor={theme.colors.textMuted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity
            style={[styles.button, submitting && styles.buttonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={theme.colors.onAccent} />
            ) : (
              <Text style={styles.buttonText}>
                {mode === 'login' ? 'Entrar a Mira' : 'Crear cuenta'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.switchBtn}
            onPress={() => setMode((m) => (m === 'login' ? 'signup' : 'login'))}
          >
            <Text style={styles.switchText}>
              {mode === 'login'
                ? '¿Primera vez? Crea tu cuenta'
                : '¿Ya tienes cuenta? Inicia sesión'}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    container: {
      flex: 1,
      justifyContent: 'center',
      padding: 24,
      gap: 24,
    },
    header: {
      gap: 10,
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    logo: {
      width: 52,
      height: 52,
    },
    brand: {
      color: theme.colors.text,
      fontSize: 46,
      fontFamily: theme.fonts.extrabold,
      letterSpacing: -1.5,
    },
    subtitle: {
      color: theme.colors.textMuted,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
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
      lineHeight: 18,
    },
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 20,
      gap: 12,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    input: {
      backgroundColor: theme.colors.surfaceAlt,
      color: theme.colors.text,
      borderRadius: theme.radius.md,
      paddingHorizontal: 14,
      paddingVertical: 14,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    button: {
      backgroundColor: theme.colors.accent,
      borderRadius: theme.radius.md,
      paddingVertical: 15,
      alignItems: 'center',
      marginTop: 6,
    },
    buttonDisabled: {
      opacity: 0.6,
    },
    buttonText: {
      color: theme.colors.onAccent,
      fontFamily: theme.fonts.bold,
      fontSize: 16,
    },
    switchBtn: {
      paddingVertical: 8,
      alignItems: 'center',
    },
    switchText: {
      color: theme.colors.textMuted,
      fontFamily: theme.fonts.medium,
      fontSize: 14,
    },
  });
