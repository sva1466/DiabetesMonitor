import type { ReactNode } from 'react';
import { View } from 'react-native';
import Text from './Text';

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

type BadgeProps = {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
};

function Badge({ children, variant = 'default', className = '' }: BadgeProps) {
  const badgeStyles: Record<BadgeVariant, string> = {
    default: 'bg-primary',
    secondary: 'bg-secondary',
    destructive: 'bg-destructive',
    outline: 'border border-border bg-surface',
  };

  const textStyles: Record<BadgeVariant, string> = {
    default: 'text-white',
    secondary: 'text-text',
    destructive: 'text-white',
    outline: 'text-text',
  };

  return (
    <View
      className={`
        self-start rounded-md px-2.5 py-1
        ${badgeStyles[variant]}
        ${className}
      `}
    >
      <Text
        variant="caption"
        className={`font-medium ${textStyles[variant]}`}
        style={{ fontFamily: 'Roboto' }}
      >
        {children}
      </Text>
    </View>
  );
}

export default Badge;
