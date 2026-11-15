import type { ReactNode } from 'react';
import { View } from 'react-native';

type CardProps = {
  children: ReactNode;
  className?: string;
};

function Card({ children, className = '' }: CardProps) {
  return (
    <View
      className={`rounded-xl border border-border bg-surface p-5 ${className}`}
    >
      {children}
    </View>
  );
}

export default Card;
