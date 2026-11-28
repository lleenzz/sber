import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  type LayoutChangeEvent,
  Platform,
  type View,
} from 'react-native';

const ANDROID_RESIZE_THRESHOLD_PX = 50;

interface UseKeyboardChatFixOptions {
  bottomInset?: number;
  onKeyboardShow?: () => void;
}

/**
 * Coordinates SafeArea bottom inset, iOS KeyboardAvoidingView, and Android
 * window/container resize detection so built APKs (where edge-to-edge may
 * prevent adjustResize from shrinking the view) lift the input cleanly above
 * the keyboard without double padding.
 */
export function useKeyboardChatFix({
  bottomInset = 0,
  onKeyboardShow,
}: UseKeyboardChatFixOptions = {}) {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [androidExtraPadding, setAndroidExtraPadding] = useState(0);

  const containerRef = useRef<View>(null);
  const rootHeightRef = useRef(0);
  const baselineHeightRef = useRef(0);
  const baselineWindowHeightRef = useRef(Dimensions.get('window').height);
  const isKeyboardOpenRef = useRef(false);
  const keyboardHeightRef = useRef(0);
  const bottomInsetRef = useRef(bottomInset);
  const androidCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iosShowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const onKeyboardShowRef = useRef(onKeyboardShow);

  useEffect(() => {
    onKeyboardShowRef.current = onKeyboardShow;
  }, [onKeyboardShow]);

  useEffect(() => {
    bottomInsetRef.current = bottomInset;
  }, [bottomInset]);

  const clearPendingTimers = useCallback(() => {
    if (androidCheckTimerRef.current) {
      clearTimeout(androidCheckTimerRef.current);
      androidCheckTimerRef.current = null;
    }
    if (iosShowTimerRef.current) {
      clearTimeout(iosShowTimerRef.current);
      iosShowTimerRef.current = null;
    }
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const evaluateAndroidPadding = useCallback((measuredHeight?: number) => {
    if (Platform.OS !== 'android' || !isKeyboardOpenRef.current) return;

    const kbHeight = keyboardHeightRef.current;
    if (kbHeight <= 0) {
      setAndroidExtraPadding(0);
      return;
    }

    const currentHeight = measuredHeight ?? rootHeightRef.current;
    const baseline = baselineHeightRef.current;
    const windowDelta =
      baselineWindowHeightRef.current - Dimensions.get('window').height;
    const containerDelta =
      baseline > 0 && currentHeight > 0 ? baseline - currentHeight : windowDelta;
    const delta = Math.max(0, containerDelta);

    if (delta >= ANDROID_RESIZE_THRESHOLD_PX) {
      // OS already resized the container (adjustResize); avoid double padding
      setAndroidExtraPadding(0);
    } else {
      // Container did not shrink (e.g. Android 15 edge-to-edge in built APK).
      // In ReactRootView (API 30+), keyboard height excludes barInsets.bottom,
      // while SafeAreaView(edges=['top']) spans behind the bottom nav bar.
      const insetOffset = Math.max(0, bottomInsetRef.current);
      setAndroidExtraPadding(Math.round(kbHeight + insetOffset));
    }
  }, []);

  const measureAndEvaluateAndroid = useCallback(() => {
    if (Platform.OS !== 'android' || !isKeyboardOpenRef.current) return;

    const node = containerRef.current;
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((_x, _y, _width, height) => {
        if (!isKeyboardOpenRef.current) return;
        const resolvedHeight = height > 0 ? height : rootHeightRef.current;
        if (resolvedHeight > 0) {
          rootHeightRef.current = resolvedHeight;
        }
        evaluateAndroidPadding(resolvedHeight);
      });
      return;
    }

    evaluateAndroidPadding(rootHeightRef.current);
  }, [evaluateAndroidPadding]);

  const onRootLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent.layout.height;
      if (height <= 0) return;

      rootHeightRef.current = height;
      if (!isKeyboardOpenRef.current) {
        baselineHeightRef.current = height;
        baselineWindowHeightRef.current = Dimensions.get('window').height;
        return;
      }

      if (Platform.OS === 'android') {
        evaluateAndroidPadding(height);
      }
    },
    [evaluateAndroidPadding],
  );

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const dimSub = Dimensions.addEventListener('change', ({ window }) => {
      if (!isKeyboardOpenRef.current) {
        baselineWindowHeightRef.current = window.height;
      } else if (Platform.OS === 'android') {
        measureAndEvaluateAndroid();
      }
    });

    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, event => {
      clearPendingTimers();

      const kbHeight = event.endCoordinates?.height ?? 0;
      keyboardHeightRef.current = kbHeight;
      isKeyboardOpenRef.current = true;
      setIsKeyboardOpen(true);

      if (Platform.OS === 'android') {
        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          measureAndEvaluateAndroid();
          onKeyboardShowRef.current?.();
        });
        // Re-check after OS layout pass in case adjustResize finishes slightly after keyboardDidShow
        androidCheckTimerRef.current = setTimeout(() => {
          androidCheckTimerRef.current = null;
          measureAndEvaluateAndroid();
          onKeyboardShowRef.current?.();
        }, 80);
      } else {
        iosShowTimerRef.current = setTimeout(() => {
          iosShowTimerRef.current = null;
          onKeyboardShowRef.current?.();
        }, 60);
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      clearPendingTimers();
      isKeyboardOpenRef.current = false;
      keyboardHeightRef.current = 0;
      setIsKeyboardOpen(false);
      setAndroidExtraPadding(0);
    });

    return () => {
      clearPendingTimers();
      dimSub.remove();
      showSub.remove();
      hideSub.remove();
    };
  }, [clearPendingTimers, measureAndEvaluateAndroid]);

  return {
    isKeyboardOpen,
    androidExtraPadding,
    containerRef,
    onRootLayout,
  };
}
