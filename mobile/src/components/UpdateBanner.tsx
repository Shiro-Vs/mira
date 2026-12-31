import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Updates from 'expo-updates';
import { theme } from '../constants/theme';

export function UpdateBanner() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (__DEV__) return;

    let active = true;
    Updates.checkForUpdateAsync()
      .then((res) => {
        if (active && res.isAvailable) {
          setUpdateAvailable(true);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  if (!updateAvailable) return null;

  const handleApplyUpdate = async () => {
    setUpdating(true);
    try {
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch {
      setUpdating(false);
    }
  };

  return (
    <View style={styles.banner}>
      <Text style={styles.text}>Nueva actualización de Mira lista ✨</Text>
      <TouchableOpacity style={styles.btn} onPress={handleApplyUpdate} disabled={updating}>
        {updating ? (
          <ActivityIndicator size="small" color={theme.colors.white} />
        ) : (
          <Text style={styles.btnText}>Actualizar</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
  },
  text: {
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  btn: {
    backgroundColor: theme.colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
    minWidth: 88,
    alignItems: 'center',
  },
  btnText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
});
