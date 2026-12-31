import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { theme } from '../constants/theme';
import type { Space } from '../types/mira';

interface Props {
  spaces: Space[];
  activeSpaceId: string | null;
  onSelect: (spaceId: string) => void;
  compact?: boolean;
}

export function SpaceSelector({ spaces, activeSpaceId, onSelect, compact = false }: Props) {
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

const styles = StyleSheet.create({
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
    backgroundColor: 'rgba(23, 26, 34, 0.88)',
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
  },
  pillSelected: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  pillText: {
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: '600',
    maxWidth: 140,
  },
  pillTextSelected: {
    color: theme.colors.white,
  },
  countText: {
    color: theme.colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  countTextSelected: {
    color: 'rgba(255,255,255,0.9)',
  },
  emptyPill: {
    alignSelf: 'center',
    backgroundColor: 'rgba(23, 26, 34, 0.85)',
    borderRadius: theme.radius.full,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  emptyText: {
    color: theme.colors.textMuted,
    fontSize: 12,
  },
});
