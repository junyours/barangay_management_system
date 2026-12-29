import React, { createContext, useContext, useMemo } from 'react';
import { useAuth } from './AuthContext';

interface RoleContextType {
  roles: string[];
  hasRole: (roleName: string) => boolean;
  hasAnyRole: (roleNames: string[]) => boolean;
  isResident: boolean;
  isZoneLeader: boolean;
  isBHW: boolean;
  isBNS: boolean;
  isSuperAdmin: boolean;
  isBarangayCaptain: boolean;
  isBarangaySecretary: boolean;
  isBarangayTreasurer: boolean;
  isFrontDesk: boolean;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export const RoleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  const roles = useMemo(() => {
    return user?.roles?.map((role) => role.name) || [];
  }, [user]);

  const hasRole = (roleName: string): boolean => {
    return roles.includes(roleName);
  };

  const hasAnyRole = (roleNames: string[]): boolean => {
    return roleNames.some((role) => roles.includes(role));
  };

  const isResident = hasRole('Resident');
  const isZoneLeader = hasRole('Zone Leader');
  const isBHW = hasRole('Barangay Health Worker');
  const isBNS = hasRole('Barangay Nutrition Scholar');
  const isSuperAdmin = hasRole('Super Admin');
  const isBarangayCaptain = hasRole('Barangay Captain');
  const isBarangaySecretary = hasRole('Barangay Secretary');
  const isBarangayTreasurer = hasRole('Barangay Treasurer');
  const isFrontDesk = hasRole('Front Desk Clerk');

  return (
    <RoleContext.Provider
      value={{
        roles,
        hasRole,
        hasAnyRole,
        isResident,
        isZoneLeader,
        isBHW,
        isBNS,
        isSuperAdmin,
        isBarangayCaptain,
        isBarangaySecretary,
        isBarangayTreasurer,
        isFrontDesk,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
};

export const useRole = () => {
  const context = useContext(RoleContext);
  if (context === undefined) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return context;
};

export default RoleContext;