import { TextInput, type TextInputProps } from 'react-native';

type InputProps = TextInputProps & {
  className?: string;
};

function Input({ className = '', ...props }: InputProps) {
  return (
    <TextInput
      {...props}
      placeholderTextColor={props.placeholderTextColor ?? '#A3A3A3'}
      className={`
        rounded-lg border border-border bg-surface
        px-4 py-3 text-base text-text
        ${className}
      `}
    />
  );
}

export default Input;
