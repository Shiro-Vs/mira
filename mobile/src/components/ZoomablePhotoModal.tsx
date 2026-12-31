import React, { useEffect, useMemo } from 'react';
import {
  Dimensions,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../context/ThemeContext';
import type { MiraTheme } from '../constants/theme';
import type { Moment } from '../types/mira';

interface Props {
  moment: Moment | null;
  onClose: () => void;
}

export function ZoomablePhotoModal({ moment, onClose }: Props) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { width: screenW, height: screenH } = Dimensions.get('window');

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const dismissY = useSharedValue(0);

  useEffect(() => {
    if (moment) {
      scale.value = 1;
      savedScale.value = 1;
      translateX.value = 0;
      translateY.value = 0;
      savedX.value = 0;
      savedY.value = 0;
      dismissY.value = 0;
    }
  }, [moment, scale, savedScale, translateX, translateY, savedX, savedY, dismissY]);

  const pinchGesture = Gesture.Pinch()
    .onUpdate((e) => {
      const next = Math.max(1, Math.min(4, savedScale.value * e.scale));
      scale.value = next;
    })
    .onEnd(() => {
      if (scale.value <= 1.04) {
        scale.value = withSpring(1);
        savedScale.value = 1;
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
        savedX.value = 0;
        savedY.value = 0;
      } else {
        savedScale.value = scale.value;
      }
    });

  const panGesture = Gesture.Pan()
    .maxPointers(1)
    .onUpdate((e) => {
      if (scale.value > 1.04) {
        const maxX = ((scale.value - 1) * screenW) / 2;
        const maxY = ((scale.value - 1) * screenH * 0.78) / 2;
        translateX.value = Math.max(-maxX, Math.min(maxX, savedX.value + e.translationX));
        translateY.value = Math.max(-maxY, Math.min(maxY, savedY.value + e.translationY));
      } else if (e.translationY > 0) {
        dismissY.value = e.translationY;
      }
    })
    .onEnd((e) => {
      if (scale.value > 1.04) {
        savedX.value = translateX.value;
        savedY.value = translateY.value;
      } else if (e.translationY > 110 || e.velocityY > 750) {
        dismissY.value = withTiming(screenH, { duration: 170 }, (finished) => {
          if (finished) {
            runOnJS(onClose)();
          }
        });
      } else {
        dismissY.value = withSpring(0);
      }
    });

  const composedGesture = Gesture.Simultaneous(pinchGesture, panGesture);

  const imageAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dismissY.value }],
  }));

  return (
    <Modal
      visible={Boolean(moment)}
      transparent={false}
      statusBarTranslucent
      animationType="slide"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[styles.sheet, sheetAnimatedStyle]}>
          {/* Foto a pantalla completa con zoom nativo libre de 2 dedos */}
          <GestureDetector gesture={composedGesture}>
            <Animated.View style={styles.canvas}>
              {moment && (
                <Animated.Image
                  source={{ uri: moment.image_url }}
                  style={[
                    styles.photo,
                    { width: screenW, height: screenH },
                    imageAnimatedStyle,
                  ]}
                  resizeMode="contain"
                />
              )}
            </Animated.View>
          </GestureDetector>

          {/* Barra superior flotante */}
          <SafeAreaView style={styles.topOverlay} edges={['top']} pointerEvents="box-none">
            <View style={styles.handle} />
            <View style={styles.topBar}>
              <View style={styles.authorRow}>
                {moment?.author?.avatar_url ? (
                  <Image source={{ uri: moment.author.avatar_url }} style={styles.avatarImg} />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Text style={styles.avatarInitial}>
                      {(moment?.author?.display_name?.[0] ?? 'M').toUpperCase()}
                    </Text>
                  </View>
                )}
                <View>
                  <Text style={styles.authorName}>{moment?.author?.display_name ?? 'Miembro'}</Text>
                  {moment && (
                    <Text style={styles.dateText}>
                      {new Date(moment.created_at).toLocaleString([], {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  )}
                </View>
              </View>

              <Pressable style={styles.closeBtn} onPress={onClose}>
                <Ionicons name="close" size={22} color={theme.colors.onPhoto} />
              </Pressable>
            </View>
          </SafeAreaView>

          {/* Nota abajo si existe */}
          {moment?.note ? (
            <SafeAreaView style={styles.bottomOverlay} edges={['bottom']} pointerEvents="none">
              <View style={styles.notePill}>
                <Text style={styles.note}>{moment.note}</Text>
              </View>
            </SafeAreaView>
          ) : null}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.lightboxBg,
    },
    sheet: {
      flex: 1,
      backgroundColor: theme.colors.lightboxBg,
    },
    canvas: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'hidden',
    },
    photo: {
      backgroundColor: theme.colors.lightboxBg,
    },
    topOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.overlayBorder,
      alignSelf: 'center',
      marginTop: 8,
    },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    authorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.colors.overlayMedium,
      paddingRight: 14,
      paddingLeft: 6,
      paddingVertical: 5,
      borderRadius: theme.radius.full,
    },
    avatarImg: {
      width: 34,
      height: 34,
      borderRadius: 17,
    },
    avatarFallback: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.colors.navBarBg,
      justifyContent: 'center',
      alignItems: 'center',
    },
    avatarInitial: {
      color: theme.colors.onPhoto,
      fontSize: 14,
      fontFamily: theme.fonts.extrabold,
    },
    authorName: {
      color: theme.colors.onPhoto,
      fontSize: 14,
      fontFamily: theme.fonts.bold,
    },
    dateText: {
      color: theme.colors.onPhotoMuted,
      fontSize: 11,
      fontFamily: theme.fonts.regular,
    },
    closeBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.colors.overlayMedium,
      justifyContent: 'center',
      alignItems: 'center',
    },
    bottomOverlay: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      paddingHorizontal: 20,
      paddingBottom: 16,
      alignItems: 'center',
    },
    notePill: {
      backgroundColor: theme.colors.overlayStrong,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: theme.radius.lg,
      maxWidth: '100%',
    },
    note: {
      color: theme.colors.onPhoto,
      fontSize: 14,
      fontFamily: theme.fonts.medium,
      textAlign: 'center',
      lineHeight: 20,
    },
  });
