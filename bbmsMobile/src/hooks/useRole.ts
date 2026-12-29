import { useMemo } from 'react';
import { useAuth } from './useAuth';

export const useRole = () => {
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

  return {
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
  };
};

export default useRole;