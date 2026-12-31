import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../context/ThemeContext';
import {
  getSpaceColorHex,
  getSpaceIconName,
  type MiraTheme,
} from '../constants/theme';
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
        const spaceHex = getSpaceColorHex(space.color);
        const iconName = getSpaceIconName(space.icon);

        return (
          <TouchableOpacity
            key={space.id}
            style={[
              styles.pill,
              selected && { backgroundColor: spaceHex, borderColor: spaceHex },
            ]}
            onPress={() => onSelect(space.id)}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: selected ? theme.colors.overlaySoft : spaceHex },
              ]}
            >
              <Ionicons name={iconName} size={12} color={theme.colors.onPhoto} />
            </View>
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
      gap: 7,
      backgroundColor: onCamera ? theme.colors.overlayStrong : theme.colors.surfaceAlt,
      borderWidth: 1,
      borderColor: onCamera ? theme.colors.overlayBorder : theme.colors.bg,
      paddingLeft: 7,
      paddingRight: 13,
      paddingVertical: 7,
      borderRadius: theme.radius.full,
    },
    iconBadge: {
      width: 24,
      height: 24,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
    },
    pillText: {
      color: onCamera ? theme.colors.onPhoto : theme.colors.text,
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
      maxWidth: 140,
    },
    pillTextSelected: {
      color: theme.colors.onPhoto,
    },
    countText: {
      color: onCamera ? theme.colors.onPhotoMuted : theme.colors.textMuted,
      fontSize: 11,
      fontFamily: theme.fonts.semibold,
    },
    countTextSelected: {
      color: theme.colors.onPhotoMuted,
    },
    emptyPill: {
      alignSelf: 'center',
      backgroundColor: onCamera ? theme.colors.overlayStrong : theme.colors.surfaceAlt,
      borderRadius: theme.radius.full,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    emptyText: {
      color: onCamera ? theme.colors.onPhotoMuted : theme.colors.textMuted,
      fontSize: 12,
      fontFamily: theme.fonts.medium,
    },
  });
