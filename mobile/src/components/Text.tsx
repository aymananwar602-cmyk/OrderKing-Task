import { Text as NativeText, type TextProps } from 'react-native';
import { fonts, useTheme, type Theme } from '@/lib/theme';

const VARIANTS = {
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36 },
  heading: { fontFamily: fonts.display, fontSize: 20, lineHeight: 25 },
  strong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
};

type ColorName = { [Key in keyof Theme]: Theme[Key] extends string ? Key : never }[keyof Theme];

interface Props extends TextProps {
  variant?: keyof typeof VARIANTS;
  color?: ColorName;
}

export function Text({ variant = 'body', color = 'ink', style, ...props }: Props) {
  const theme = useTheme();
  return (
    <NativeText
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
      {...props}
      style={[VARIANTS[variant], { color: theme[color] }, style]}
    />
  );
}
