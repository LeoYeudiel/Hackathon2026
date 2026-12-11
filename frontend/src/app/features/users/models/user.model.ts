export type UserRole = 'ADMIN' | 'USER';

export interface ManagedUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  department: string;
  phone: string;
  active: boolean;
  createdAt: string;
}

export type UserPayload = Omit<ManagedUser, 'id' | 'createdAt'>;
