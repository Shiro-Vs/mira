import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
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

function getTouchDistance(
  t1: { pageX: number; pageY: number },
  t2: { pageX: number; pageY: number }
): number {
  const dx = t1.pageX - t2.pageX;
  const dy = t1.pageY - t2.pageY;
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

  const currentScale = useRef(1);
  const currentPan = useRef({ x: 0, y: 0 });
  const pinchStartDist = useRef<number | null>(null);
  const pinchStartScale = useRef(1);
  const panStart = useRef({ x: 0, y: 0 });
  const wasPinching = useRef(false);
  const [isZoomed, setIsZoomed] = useState(false);

  const resetTransform = () => {
    currentScale.current = 1;
    currentPan.current = { x: 0, y: 0 };
    pinchStartDist.current = null;
    wasPinching.current = false;
    setIsZoomed(false);
    scaleAnim.setValue(1);
    panX.setValue(0);
    panY.setValue(0);
    dismissY.setValue(0);
  };

  useEffect(() => {
    if (moment) {
      resetTransform();
    }
  }, [moment]);

  const animateBackToOne = () => {
    currentScale.current = 1;
    currentPan.current = { x: 0, y: 0 };
    setIsZoomed(false);
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
      Animated.spring(panX, { toValue: 0, useNativeDriver: true }),
      Animated.spring(panY, { toValue: 0, useNativeDriver: true }),
    ]).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (evt, gesture) =>
        evt.nativeEvent.touches.length >= 2 ||
        Math.abs(gesture.dx) > 3 ||
        Math.abs(gesture.dy) > 3,
      onPanResponderGrant: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          wasPinching.current = true;
          pinchStartDist.current = getTouchDistance(touches[0], touches[1]);
          pinchStartScale.current = currentScale.current;
        } else {
          wasPinching.current = false;
          pinchStartDist.current = null;
          panStart.current = { ...currentPan.current };
        }
      },
      onPanResponderMove: (evt, gesture) => {
        const touches = evt.nativeEvent.touches;

        // 2 dedos: zoom libre continuo e independiente (1x a 4x)
        if (touches.length >= 2) {
          wasPinching.current = true;
          const dist = getTouchDistance(touches[0], touches[1]);
          if (pinchStartDist.current === null || pinchStartDist.current < 10) {
            pinchStartDist.current = dist;
            pinchStartScale.current = currentScale.current;
            return;
          }
          const nextScale = Math.max(
            1,
            Math.min(4, pinchStartScale.current * (dist / pinchStartDist.current))
          );
          currentScale.current = nextScale;
          scaleAnim.setValue(nextScale);
          setIsZoomed(nextScale > 1.03);

          // Si volvió cerca de 1x, centrar pan
          if (nextScale <= 1.03) {
            currentPan.current = { x: 0, y: 0 };
            panX.setValue(0);
            panY.setValue(0);
          }
          return;
        }

        // Si acaba de soltar uno de los 2 dedos del pinch, no disparar cierre
        if (wasPinching.current) {
          return;
        }

        // 1 dedo con zoom activo: moverse libremente por la foto
        if (currentScale.current > 1.03) {
          const maxOffsetX = ((currentScale.current - 1) * screenW) / 2;
          const maxOffsetY = ((currentScale.current - 1) * screenH * 0.78) / 2;
          const nx = Math.max(-maxOffsetX, Math.min(maxOffsetX, panStart.current.x + gesture.dx));
          const ny = Math.max(-maxOffsetY, Math.min(maxOffsetY, panStart.current.y + gesture.dy));
          currentPan.current = { x: nx, y: ny };
          panX.setValue(nx);
          panY.setValue(ny);
          return;
        }

        // 1 dedo sin zoom: deslizar hacia abajo para cerrar
        if (gesture.dy > 0) {
          dismissY.setValue(gesture.dy);
        }
      },
      onPanResponderRelease: (_evt, gesture) => {
        pinchStartDist.current = null;

        if (wasPinching.current) {
          wasPinching.current = false;
          if (currentScale.current <= 1.05) {
            animateBackToOne();
          }
          return;
        }

        // Si estaba sin zoom y deslizó hacia abajo -> cerrar
        if (currentScale.current <= 1.03) {
          if (gesture.dy > 110 || gesture.vy > 0.75) {
            Animated.timing(dismissY, {
              toValue: screenH,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              onClose();
            });
          } else {
            Animated.spring(dismissY, {
              toValue: 0,
              useNativeDriver: true,
            }).start();
          }
        }
      },
    })
  ).current;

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
          {/* Imagen a pantalla completa con zoom libre de 2 dedos */}
          <View style={styles.canvas} {...panResponder.panHandlers}>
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

          {/* Barra superior flotante sobre la foto a pantalla completa */}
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
                  <Pressable style={styles.resetBtn} onPress={animateBackToOne}>
                    <Text style={styles.resetBtnText}>1x</Text>
                  </Pressable>
                )}
                <Pressable style={styles.closeBtn} onPress={onClose}>
                  <Ionicons name="close" size={22} color={theme.colors.onPhoto} />
                </Pressable>
              </View>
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
