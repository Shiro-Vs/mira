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
  const lastTap = useRef(0);
  const [isZoomed, setIsZoomed] = useState(false);

  const resetTransform = () => {
    currentScale.current = 1;
    currentPan.current = { x: 0, y: 0 };
    pinchStartDist.current = null;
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
      onMoveShouldSetPanResponder: (_evt, gesture) =>
        Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
      onPanResponderGrant: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          pinchStartDist.current = getTouchDistance(touches[0], touches[1]);
          pinchStartScale.current = currentScale.current;
        } else {
          pinchStartDist.current = null;
          panStart.current = { ...currentPan.current };
        }
      },
      onPanResponderMove: (evt, gesture) => {
        const touches = evt.nativeEvent.touches;

        // 2 dedos: zoom libre (pinch-to-zoom)
        if (touches.length >= 2) {
          const dist = getTouchDistance(touches[0], touches[1]);
          if (pinchStartDist.current === null || pinchStartDist.current === 0) {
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
          setIsZoomed(nextScale > 1.04);
          return;
        }

        // 1 dedo con zoom activo: arrastrar libremente la foto
        if (currentScale.current > 1.04) {
          const maxOffsetX = ((currentScale.current - 1) * screenW) / 2;
          const maxOffsetY = ((currentScale.current - 1) * screenH * 0.68) / 2;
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

        // Detectar doble toque si casi no movió el dedo
        if (Math.abs(gesture.dx) < 6 && Math.abs(gesture.dy) < 6) {
          const now = Date.now();
          if (now - lastTap.current < 280) {
            if (currentScale.current > 1.05) {
              animateBackToOne();
            } else {
              currentScale.current = 2.2;
              setIsZoomed(true);
              Animated.spring(scaleAnim, { toValue: 2.2, useNativeDriver: true }).start();
            }
          }
          lastTap.current = now;
        }

        // Si estaba sin zoom y deslizó hacia abajo lo suficiente -> cerrar
        if (currentScale.current <= 1.04) {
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
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.sheet, { transform: [{ translateY: dismissY }] }]}>
          <SafeAreaView style={styles.safe}>
            {/* Handle superior para indicar que se desliza hacia abajo */}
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

            {/* Zona de imagen con pinch-to-zoom libre y arrastre */}
            <View style={styles.canvas} {...panResponder.panHandlers}>
              {moment && (
                <Animated.Image
                  source={{ uri: moment.image_url }}
                  style={[
                    styles.photo,
                    {
                      width: screenW,
                      height: screenH * 0.72,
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

            <View style={styles.footer}>
              {moment?.note ? (
                <Text style={styles.note}>{moment.note}</Text>
              ) : (
                <Text style={styles.hint}>Pellizca para hacer zoom · Desliza abajo para cerrar</Text>
              )}
            </View>
          </SafeAreaView>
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
    safe: {
      flex: 1,
      justifyContent: 'space-between',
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
    },
    avatarImg: {
      width: 36,
      height: 36,
      borderRadius: 18,
    },
    avatarFallback: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.colors.navBarBg,
      justifyContent: 'center',
      alignItems: 'center',
    },
    avatarInitial: {
      color: theme.colors.onPhoto,
      fontSize: 15,
      fontFamily: theme.fonts.extrabold,
    },
    authorName: {
      color: theme.colors.onPhoto,
      fontSize: 16,
      fontFamily: theme.fonts.bold,
    },
    dateText: {
      color: theme.colors.onPhotoMuted,
      fontSize: 12,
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
      backgroundColor: theme.colors.navBarBg,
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
      backgroundColor: theme.colors.navBarBg,
      justifyContent: 'center',
      alignItems: 'center',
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
    footer: {
      paddingHorizontal: 20,
      paddingVertical: 14,
      alignItems: 'center',
    },
    note: {
      color: theme.colors.onPhoto,
      fontSize: 15,
      fontFamily: theme.fonts.medium,
      textAlign: 'center',
      lineHeight: 22,
    },
    hint: {
      color: theme.colors.onPhotoMuted,
      fontSize: 12,
      fontFamily: theme.fonts.regular,
    },
  });
