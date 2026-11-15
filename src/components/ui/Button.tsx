import { Pressable, Text } from 'react-native';

type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'destructive'
  | 'ghost'
  | 'text';

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  className?: string;
};

function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  className = '',
}: ButtonProps) {
  const buttonStyles: Record<ButtonVariant, string> = {
    primary: 'items-center justify-center rounded-lg bg-primary py-3',
    secondary: 'items-center justify-center rounded-lg bg-secondary py-3',
    outline:
      'items-center justify-center rounded-lg border border-border bg-surface py-3',
    destructive: 'items-center justify-center rounded-lg bg-destructive py-3',
    ghost: 'items-center justify-center rounded-lg py-3',
    text: 'items-center justify-center py-3',
  };

  const textStyles: Record<ButtonVariant, string> = {
    primary: 'text-white',
    secondary: 'text-text',
    outline: 'text-text',
    destructive: 'text-white',
    ghost: 'text-text',
    text: 'text-textSecondary',
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`${buttonStyles[variant]} ${
        disabled ? 'opacity-50' : 'active:opacity-80'
      } ${className}`}
    >
      <Text
        className={`text-base font-semibold ${textStyles[variant]}`}
        style={{ fontFamily: 'Roboto' }}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export default Button;
