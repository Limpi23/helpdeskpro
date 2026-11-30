import axios from 'axios';
import { User } from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const api = axios.create({ baseURL: API_URL });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export type Role = User['role'];

export interface AdminUser extends User {
  isActive: boolean;
  googleId?: string | null;
  ticketsCreadosCount: number;
  ticketsAsignadosCount: number;
}

export interface UserFilters {
  search?: string;
  role?: Role;
  status?: 'active' | 'inactive' | 'all';
}

export interface CreateUserInput {
  email: string;
  name: string;
  role: Role;
}

export interface UpdateUserInput {
  name?: string;
  role?: Role;
  isActive?: boolean;
}

export const userService = {
  list: async (filters: UserFilters = {}): Promise<AdminUser[]> => {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined && v !== ''));
    return (await api.get<AdminUser[]>('/users', { params })).data;
  },
  create: async (input: CreateUserInput): Promise<AdminUser> => (await api.post<AdminUser>('/users', input)).data,
  update: async (id: string, input: UpdateUserInput): Promise<AdminUser> =>
    (await api.patch<AdminUser>(`/users/${id}`, input)).data,
};
