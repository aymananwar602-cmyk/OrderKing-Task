import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/lib/theme';

/** Daylight falling through a window, the backdrop that the glass panels sit on. */
export function Screen({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const beam = (left: number, size: number) =>
    `${(left + 0.55) * width},0 ${(left + size + 0.55) * width},0 ${(left + size - 0.25) * width},${height} ${(left - 0.25) * width},${height}`;

  return (
    <View style={{ flex: 1, backgroundColor: theme.sky[1] }}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="sky" x1="0" y1="0" x2="0.3" y2="1">
              <Stop offset="0" stopColor={theme.sky[0]} />
              <Stop offset="0.45" stopColor={theme.sky[1]} />
              <Stop offset="1" stopColor={theme.sky[2]} />
            </LinearGradient>
            <RadialGradient id="glow" cx="0.95" cy="0.02" r="0.5">
              <Stop offset="0" stopColor={theme.glow} stopOpacity={0.6} />
              <Stop offset="1" stopColor={theme.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={width} height={height} fill="url(#sky)" />
          <Polygon points={beam(-0.22, 0.3)} fill={theme.beam} />
          <Polygon points={beam(0.14, 0.2)} fill={theme.beam} />
          <Rect width={width} height={height} fill="url(#glow)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}
