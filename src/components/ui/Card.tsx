import type { ReactNode } from 'react';
import { View } from 'react-native';

type CardProps = {
  children: ReactNode;
  className?: string;
};

function Card({ children, className = '' }: CardProps) {
  return (
    <View className={`rounded-2xl bg-surface p-5 shadow-sm ${className}`}>
      {children}
    </View>
  );
}

export default Card;
