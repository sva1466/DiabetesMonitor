import { Pressable, Text } from 'react-native';

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'text';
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
  const buttonStyles = {
    primary: 'items-center rounded-xl bg-primary py-4',
    secondary: 'items-center rounded-xl border border-border bg-surface py-4',
    text: 'items-center py-4',
  };

  const textStyles = {
    primary: 'text-white',
    secondary: 'text-text',
    text: 'text-textSecondary',
  };

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={`${buttonStyles[variant]} ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
    >
      <Text className={`text-base font-semibold ${textStyles[variant]}`}>
        {title}
      </Text>
    </Pressable>
  );
}

export default Button;
