import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { RoomStatus } from '@/lib/types';
import { useTheme } from '@/lib/theme';

const COLORS = {
  light: { done: ['#EE6F17', '#FFD9B0'], due: ['#CBB9AB', '#EDE3DA'], overdue: ['#7F1730', '#BC5166'] },
  // At night a clean room is a lit window.
  dark: { done: ['#FFD27D', '#FF9636'], due: ['#4A3427', '#6F5546'], overdue: ['#A3213C', '#D9687A'] },
};

const WORDS: Record<RoomStatus, string> = { done: 'Clean', due: 'Due', overdue: 'Overdue' };

/** A window that is as clear, foggy or dirty as the room behind it. The same picture as the dashboard's building. */
export function Pane({ status, size }: { status: RoomStatus; size: number }) {
  const { dark } = useTheme();
  const id = useId();
  const [top, bottom] = COLORS[dark ? 'dark' : 'light'][status];
  const frame = dark ? '#F3D9C4' : '#FFFFFF';

  return (
    <View accessibilityLabel={WORDS[status]} style={{ borderRadius: size * 0.14, boxShadow: '0 4px 10px -4px rgba(110,45,8,0.55)' }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id={`${id}g`} x1="0" y1="0" x2="0.2" y2="1">
            <Stop offset="0" stopColor={top} />
            <Stop offset="1" stopColor={bottom} />
          </LinearGradient>
          <ClipPath id={`${id}c`}><Rect x="2" y="2" width="60" height="60" rx="8" /></ClipPath>
        </Defs>
        <G clipPath={`url(#${id}c)`}>
          <Rect width="64" height="64" fill={`url(#${id}g)`} />
          {status === 'done' && <Path d="M30-2h12L12 66H0zM48-2h5L23 66h-5z" fill="#FFFFFF" opacity={dark ? 0.55 : 0.8} />}
          {status === 'due' && (
            <G fill="#FFFFFF" opacity={dark ? 0.12 : 0.6}>
              <Circle cx="18" cy="20" r="11" /><Circle cx="44" cy="42" r="14" /><Circle cx="38" cy="12" r="7" /><Circle cx="14" cy="48" r="6" />
            </G>
          )}
          {status === 'overdue' && (
            <G fill="#320410" opacity={0.28}>
              <Circle cx="18" cy="46" r="12" /><Circle cx="46" cy="18" r="13" /><Circle cx="42" cy="50" r="6" />
            </G>
          )}
        </G>
        <Path d="M32 2v60M2 39h60" stroke={frame} strokeWidth={3} />
        <Rect x="2" y="2" width="60" height="60" rx="8" fill="none" stroke={frame} strokeWidth={4} />
      </Svg>
    </View>
  );
}
