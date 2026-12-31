import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import type { MiraTheme } from '../constants/theme';
import type { Space } from '../types/mira';

interface Props {
  spaces: Space[];
  activeSpaceId: string | null;
  onSelect: (spaceId: string) => void;
  compact?: boolean;
  onCamera?: boolean;
}

export function SpaceSelector({
  spaces,
  activeSpaceId,
  onSelect,
  compact = false,
  onCamera = false,
}: Props) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme, onCamera), [theme, onCamera]);

  if (spaces.length === 0) {
    return (
      <View style={styles.emptyPill}>
        <Text style={styles.emptyText}>Crea o únete a un espacio primero</Text>
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.container, compact && styles.compactContainer]}
    >
      {spaces.map((space) => {
        const selected = space.id === activeSpaceId;
        return (
          <TouchableOpacity
            key={space.id}
            style={[styles.pill, selected && styles.pillSelected]}
            onPress={() => onSelect(space.id)}
            activeOpacity={0.8}
          >
            <Text style={[styles.pillText, selected && styles.pillTextSelected]} numberOfLines={1}>
              {space.name}
            </Text>
            <Text style={[styles.countText, selected && styles.countTextSelected]}>
              {space.members.length}/{space.max_members}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const createStyles = (theme: MiraTheme, onCamera: boolean) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 16,
      gap: 8,
      alignItems: 'center',
    },
    compactContainer: {
      paddingHorizontal: 12,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: onCamera ? theme.colors.overlayStrong : theme.colors.surface,
      borderWidth: 1,
      borderColor: onCamera ? theme.colors.overlayBorder : theme.colors.border,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: theme.radius.full,
    },
    pillSelected: {
      backgroundColor: theme.colors.accent,
      borderColor: theme.colors.accent,
    },
    pillText: {
      color: onCamera ? theme.colors.onPhoto : theme.colors.text,
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
      maxWidth: 140,
    },
    pillTextSelected: {
      color: theme.colors.onAccent,
    },
    countText: {
      color: onCamera ? theme.colors.onPhotoMuted : theme.colors.textMuted,
      fontSize: 11,
      fontFamily: theme.fonts.semibold,
    },
    countTextSelected: {
      color: theme.colors.onAccent,
      opacity: 0.85,
    },
    emptyPill: {
      alignSelf: 'center',
      backgroundColor: onCamera ? theme.colors.overlayStrong : theme.colors.surface,
      borderRadius: theme.radius.full,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: onCamera ? theme.colors.overlayBorder : theme.colors.border,
    },
    emptyText: {
      color: onCamera ? theme.colors.onPhotoMuted : theme.colors.textMuted,
      fontSize: 12,
      fontFamily: theme.fonts.medium,
    },
  });
