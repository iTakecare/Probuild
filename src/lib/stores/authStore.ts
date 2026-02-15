import { create } from "zustand";
import type { User } from "@supabase/supabase-js";
import type { UserProfile, Company } from "@/lib/types";

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  company: Company | null;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  setProfile: (profile: UserProfile | null) => void;
  setCompany: (company: Company | null) => void;
  setLoading: (loading: boolean) => void;
  reset: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  profile: null,
  company: null,
  isLoading: true,
  setUser: (user) => set({ user }),
  setProfile: (profile) => set({ profile }),
  setCompany: (company) => set({ company }),
  setLoading: (isLoading) => set({ isLoading }),
  reset: () => set({ user: null, profile: null, company: null, isLoading: false }),
}));
