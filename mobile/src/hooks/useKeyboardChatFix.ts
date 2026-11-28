import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, type LayoutChangeEvent, Platform } from 'react-native';

interface UseKeyboardChatFixOptions {
  onKeyboardShow?: () => void;
}

/**
 * Coordinates SafeArea bottom inset, KeyboardAvoidingView behavior, and Android
 * window-resize fallback (e.g., Expo Go edge-to-edge where resize may not fire)
 * without causing double padding.
 */
export function useKeyboardChatFix({
  onKeyboardShow,
}: UseKeyboardChatFixOptions = {}) {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [androidExtraPadding, setAndroidExtraPadding] = useState(0);

  const rootHeightRef = useRef(0);
  const baselineHeightRef = useRef(0);
  const isKeyboardOpenRef = useRef(false);
  const androidCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onKeyboardShowRef = useRef(onKeyboardShow);

  useEffect(() => {
    onKeyboardShowRef.current = onKeyboardShow;
  }, [onKeyboardShow]);

  const onRootLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    if (height <= 0) return;
    rootHeightRef.current = height;
    if (!isKeyboardOpenRef.current && height > baselineHeightRef.current) {
      baselineHeightRef.current = height;
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, event => {
      isKeyboardOpenRef.current = true;
      setIsKeyboardOpen(true);

      const kbHeight = event.endCoordinates?.height ?? 0;

      if (Platform.OS === 'android') {
        if (androidCheckTimerRef.current) {
          clearTimeout(androidCheckTimerRef.current);
        }
        // Wait briefly for OS window resize; if height didn't shrink, compensate manually
        androidCheckTimerRef.current = setTimeout(() => {
          const baseline = baselineHeightRef.current;
          const current = rootHeightRef.current;
          if (baseline > 0 && current > 0 && kbHeight > 0) {
            const shrunkBy = Math.max(0, baseline - current);
            if (shrunkBy < kbHeight * 0.45) {
              setAndroidExtraPadding(Math.max(0, Math.round(kbHeight - shrunkBy)));
            } else {
              setAndroidExtraPadding(0);
            }
          }
          onKeyboardShowRef.current?.();
        }, 70);
      } else {
        setTimeout(() => {
          onKeyboardShowRef.current?.();
        }, 60);
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      if (androidCheckTimerRef.current) {
        clearTimeout(androidCheckTimerRef.current);
        androidCheckTimerRef.current = null;
      }
      isKeyboardOpenRef.current = false;
      setIsKeyboardOpen(false);
      setAndroidExtraPadding(0);
    });

    return () => {
      if (androidCheckTimerRef.current) {
        clearTimeout(androidCheckTimerRef.current);
      }
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return {
    isKeyboardOpen,
    androidExtraPadding,
    onRootLayout,
  };
}
