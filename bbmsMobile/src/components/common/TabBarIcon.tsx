import React from 'react';
import { Ionicons } from '@expo/vector-icons';

interface TabBarIconProps {
  name: string;
  color: string;
  size: number;
  focused: boolean;
}

const TabBarIcon: React.FC<TabBarIconProps> = ({
  name,
  color,
  size,
  focused,
}) => {
  const iconName = focused ? name : `${name}-outline`;
  return <Ionicons name={iconName as any} size={size} color={color} />;
};

export default TabBarIcon;