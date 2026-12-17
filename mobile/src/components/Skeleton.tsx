import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/lib/theme';
import { Glass } from './Glass';

function Bone({ width, height, radius = 8 }: { width: DimensionValue; height: number; radius?: number }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!still) opacity.value = withRepeat(withTiming(0.4, { duration: 800 }), -1, true);
  }, [still, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: theme.skeleton }, pulse]} />;
}

export function SkeletonCards({ count = 5 }: { count?: number }) {
  return (
    <View accessibilityLabel="Loading" style={{ gap: 12 }}>
      {Array.from({ length: count }, (_, i) => (
        <Glass key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 }}>
          <Bone width={58} height={58} radius={10} />
          <View style={{ flex: 1, gap: 8 }}>
            <Bone width="62%" height={16} />
            <Bone width="44%" height={13} />
          </View>
        </Glass>
      ))}
    </View>
  );
}
