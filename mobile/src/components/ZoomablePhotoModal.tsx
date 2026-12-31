import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../context/ThemeContext';
import type { MiraTheme } from '../constants/theme';
import type { Moment } from '../types/mira';

interface Props {
  moment: Moment | null;
  onClose: () => void;
}

function touchDistance(
  a: { pageX: number; pageY: number },
  b: { pageX: number; pageY: number }
): number {
  const dx = a.pageX - b.pageX;
  const dy = a.pageY - b.pageY;
  return Math.sqrt(dx * dx + dy * dy);
}

export function ZoomablePhotoModal({ moment, onClose }: Props) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { width: screenW, height: screenH } = Dimensions.get('window');

  const scaleAnim = useRef(new Animated.Value(1)).current;
  const panX = useRef(new Animated.Value(0)).current;
  const panY = useRef(new Animated.Value(0)).current;
  const dismissY = useRef(new Animated.Value(0)).current;

  const scaleRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const pinchStartDist = useRef<number | null>(null);
  const pinchStartScale = useRef(1);
  const singleStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const dismissDelta = useRef(0);
  const wasPinching = useRef(false);
  const [isZoomed, setIsZoomed] = useState(false);

  const resetAll = () => {
    scaleRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    pinchStartDist.current = null;
    singleStart.current = null;
    dismissDelta.current = 0;
    wasPinching.current = false;
    setIsZoomed(false);
    scaleAnim.setValue(1);
    panX.setValue(0);
    panY.setValue(0);
    dismissY.setValue(0);
  };

  useEffect(() => {
    if (moment) resetAll();
  }, [moment]);

  const springResetZoom = () => {
    scaleRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    setIsZoomed(false);
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
      Animated.spring(panX, { toValue: 0, useNativeDriver: true }),
      Animated.spring(panY, { toValue: 0, useNativeDriver: true }),
    ]).start();
  };

  const handleTouchStart = (e: GestureResponderEvent) => {
    const touches = e.nativeEvent.touches;
    if (touches.length >= 2) {
      wasPinching.current = true;
      singleStart.current = null;
      pinchStartDist.current = touchDistance(touches[0], touches[1]);
      pinchStartScale.current = scaleRef.current;
    } else if (touches.length === 1) {
      wasPinching.current = false;
      pinchStartDist.current = null;
      dismissDelta.current = 0;
      singleStart.current = {
        x: touches[0].pageX,
        y: touches[0].pageY,
        panX: panRef.current.x,
        panY: panRef.current.y,
      };
    }
  };

  const handleTouchMove = (e: GestureResponderEvent) => {
    const touches = e.nativeEvent.touches;

    // 2 dedos: zoom libre continuo e independiente (1x a 4x)
    if (touches.length >= 2) {
      wasPinching.current = true;
      singleStart.current = null;
      const dist = touchDistance(touches[0], touches[1]);
      if (pinchStartDist.current === null || pinchStartDist.current < 8) {
        pinchStartDist.current = dist;
        pinchStartScale.current = scaleRef.current;
        return;
      }
      const next = Math.max(1, Math.min(4, pinchStartScale.current * (dist / pinchStartDist.current)));
      scaleRef.current = next;
      scaleAnim.setValue(next);
      setIsZoomed(next > 1.03);
      if (next <= 1.03) {
        panRef.current = { x: 0, y: 0 };
        panX.setValue(0);
        panY.setValue(0);
      }
      return;
    }

    if (wasPinching.current || touches.length !== 1 || !singleStart.current) return;

    const dx = touches[0].pageX - singleStart.current.x;
    const dy = touches[0].pageY - singleStart.current.y;

    // Con zoom activo: mover la imagen libremente
    if (scaleRef.current > 1.03) {
      const maxX = ((scaleRef.current - 1) * screenW) / 2;
      const maxY = ((scaleRef.current - 1) * screenH * 0.78) / 2;
      const nx = Math.max(-maxX, Math.min(maxX, singleStart.current.panX + dx));
      const ny = Math.max(-maxY, Math.min(maxY, singleStart.current.panY + dy));
      panRef.current = { x: nx, y: ny };
      panX.setValue(nx);
      panY.setValue(ny);
      return;
    }

    // Sin zoom: deslizar hacia abajo para cerrar
    if (dy > 0) {
      dismissDelta.current = dy;
      dismissY.setValue(dy);
    }
  };

  const handleTouchEnd = (e: GestureResponderEvent) => {
    const remaining = e.nativeEvent.touches.length;
    if (remaining >= 2) return;

    if (remaining === 0) {
      pinchStartDist.current = null;
      singleStart.current = null;

      if (wasPinching.current) {
        wasPinching.current = false;
        if (scaleRef.current <= 1.05) {
          springResetZoom();
        }
        return;
      }

      if (scaleRef.current <= 1.03) {
        if (dismissDelta.current > 110) {
          Animated.timing(dismissY, {
            toValue: screenH,
            duration: 170,
            useNativeDriver: true,
          }).start(() => onClose());
        } else if (dismissDelta.current > 0) {
          Animated.spring(dismissY, { toValue: 0, useNativeDriver: true }).start();
        }
        dismissDelta.current = 0;
      }
    }
  };

  return (
    <Modal
      visible={Boolean(moment)}
      transparent={false}
      statusBarTranslucent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.sheet, { transform: [{ translateY: dismissY }] }]}>
          <View
            style={styles.canvas}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {moment && (
              <Animated.Image
                source={{ uri: moment.image_url }}
                style={[
                  styles.photo,
                  {
                    width: screenW,
                    height: screenH,
                    transform: [
                      { translateX: panX },
                      { translateY: panY },
                      { scale: scaleAnim },
                    ],
                  },
                ]}
                resizeMode="contain"
              />
            )}
          </View>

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

              <View style={styles.topActions}>
                {isZoomed && (
                  <Pressable style={styles.resetBtn} onPress={springResetZoom}>
                    <Text style={styles.resetBtnText}>1x</Text>
                  </Pressable>
                )}
                <Pressable style={styles.closeBtn} onPress={onClose}>
                  <Ionicons name="close" size={22} color={theme.colors.onPhoto} />
                </Pressable>
              </View>
            </View>
          </SafeAreaView>

          {moment?.note ? (
            <SafeAreaView style={styles.bottomOverlay} edges={['bottom']} pointerEvents="none">
              <View style={styles.notePill}>
                <Text style={styles.note}>{moment.note}</Text>
              </View>
            </SafeAreaView>
          ) : null}
        </Animated.View>
      </View>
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
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    resetBtn: {
      height: 36,
      paddingHorizontal: 12,
      borderRadius: 18,
      backgroundColor: theme.colors.overlayMedium,
      justifyContent: 'center',
      alignItems: 'center',
    },
    resetBtnText: {
      color: theme.colors.onPhoto,
      fontSize: 13,
      fontFamily: theme.fonts.bold,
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
