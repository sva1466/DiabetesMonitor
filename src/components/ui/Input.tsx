import { TextInput, type TextInputProps } from 'react-native';

type InputProps = TextInputProps & {
  className?: string;
};

function Input({ className = '', ...props }: InputProps) {
  return <TextInput {...props} className={`text-text ${className}`} />;
}

export default Input;
