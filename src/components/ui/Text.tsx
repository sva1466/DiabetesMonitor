import type { ReactNode } from 'react';
import { Text as RNText, type TextProps } from 'react-native';

type TextVariant = 'heading' | 'body' | 'secondary' | 'caption';

type AppTextProps = TextProps & {
  children: ReactNode;
  variant?: TextVariant;
  className?: string;
};

function Text({
  children,
  variant = 'body',
  className = '',
  ...props
}: AppTextProps) {
  const variantStyles: Record<TextVariant, string> = {
    heading: 'text-2xl font-bold text-text',
    body: 'text-base text-text',
    secondary: 'text-sm text-textSecondary',
    caption: 'text-xs text-textMuted',
  };

  return (
    <RNText
      {...props}
      className={`${variantStyles[variant]} ${className}`}
      style={[{ fontFamily: 'Roboto' }, props.style]}
    >
      {children}
    </RNText>
  );
}

export default Text;
