import { createContext, type Dispatch, type SetStateAction } from "react";

export type Profile = {
  id: number;
  avatar: string;
  permission: boolean;
  name: string
}

export const ProfileContext = createContext<Profile | undefined>(undefined);
export const ProfileUpdateContext = createContext<Dispatch<SetStateAction<Profile | undefined>>>(() => undefined);
export const ProfileStatusContext = createContext<'checking' | 'guest' | 'authenticated' | 'error'>('guest');
