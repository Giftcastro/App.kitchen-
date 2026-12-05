/**
 * Dish options (v24) for the whole app: the customer's dish screen, cart and checkout, the
 * kitchen documents and the admin editors. Loaded once after sign-in and kept live.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../config/supabase';
import { useAuth } from './AuthContext';
import { MenuItem, OptionGroup } from '../types';
import { EMPTY_OPTIONS_CATALOG, OptionsCatalog, groupsForDish } from '../utils/menuOptions';
import {
  OptionChoiceInput,
  OptionGroupInput,
  createOptionChoiceInDb,
  createOptionGroupInDb,
  deleteOptionChoiceInDb,
  deleteOptionGroupInDb,
  fetchOptionsCatalogFromDb,
  setDishOptionGroupsInDb,
  updateOptionChoiceInDb,
  updateOptionGroupInDb,
} from '../services/menuOptionsService';

interface MenuOptionsContextType {
  catalog: OptionsCatalog;
  /** False until the first load finishes (or when the database has no options yet). */
  isLoaded: boolean;
  /** False before migration v24 is run: the admin screens say so. */
  isAvailable: boolean;
  groupsFor: (dish: Pick<MenuItem, 'id' | 'cycleDishId' | 'menuType'> | null | undefined) => OptionGroup[];
  refresh: () => Promise<void>;
  createGroup: (input: OptionGroupInput) => Promise<string>;
  updateGroup: (id: string, input: Partial<OptionGroupInput>) => Promise<void>;
  deleteGroup: (id: string) => Promise<void>;
  createChoice: (groupId: string, input: OptionChoiceInput) => Promise<string>;
  updateChoice: (id: string, input: Partial<OptionChoiceInput>) => Promise<void>;
  deleteChoice: (id: string) => Promise<void>;
  setDishGroups: (dish: { menuItemId?: string; cycleDishId?: string }, groupIds: string[]) => Promise<void>;
}

const MenuOptionsContext = createContext<MenuOptionsContextType | undefined>(undefined);

export const MenuOptionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const [catalog, setCatalog] = useState<OptionsCatalog>(EMPTY_OPTIONS_CATALOG);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isAvailable, setIsAvailable] = useState(false);
  const loadSeq = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++loadSeq.current;
    const fresh = await fetchOptionsCatalogFromDb();
    if (seq !== loadSeq.current) return;
    setCatalog(fresh || EMPTY_OPTIONS_CATALOG);
    setIsAvailable(!!fresh);
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (!currentUser?.id) {
      setCatalog(EMPTY_OPTIONS_CATALOG);
      setIsLoaded(false);
      return;
    }
    refresh().catch((e) => console.warn('Error loading dish options:', e));
  }, [currentUser?.id, refresh]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !currentUser?.id) return;
    let pending: ReturnType<typeof setTimeout> | null = null;
    const reload = () => {
      if (pending) clearTimeout(pending);
      pending = setTimeout(() => refresh().catch(() => {}), 300);
    };
    let channel = supabase.channel(`realtime:menu_options_${currentUser.id}`);
    for (const table of ['option_groups', 'option_choices', 'dish_option_groups']) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, reload);
    }
    channel.subscribe();
    return () => {
      if (pending) clearTimeout(pending);
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, refresh]);

  // Every admin change reloads the catalog, so all screens show the saved state.
  const thenRefresh = useCallback(
    <A extends unknown[], R>(fn: (...args: A) => Promise<R>) =>
      async (...args: A): Promise<R> => {
        const result = await fn(...args);
        await refresh();
        return result;
      },
    [refresh]
  );

  const value = useMemo<MenuOptionsContextType>(
    () => ({
      catalog,
      isLoaded,
      isAvailable,
      groupsFor: (dish) => groupsForDish(dish, catalog),
      refresh,
      createGroup: thenRefresh(createOptionGroupInDb),
      updateGroup: thenRefresh(updateOptionGroupInDb),
      deleteGroup: thenRefresh(deleteOptionGroupInDb),
      createChoice: thenRefresh(createOptionChoiceInDb),
      updateChoice: thenRefresh(updateOptionChoiceInDb),
      deleteChoice: thenRefresh(deleteOptionChoiceInDb),
      setDishGroups: thenRefresh(setDishOptionGroupsInDb),
    }),
    [catalog, isLoaded, isAvailable, refresh, thenRefresh]
  );

  return <MenuOptionsContext.Provider value={value}>{children}</MenuOptionsContext.Provider>;
};

/** Outside the provider (some tests), options are simply empty. */
const FALLBACK: MenuOptionsContextType = {
  catalog: EMPTY_OPTIONS_CATALOG,
  isLoaded: true,
  isAvailable: false,
  groupsFor: () => [],
  refresh: async () => {},
  createGroup: async () => {
    throw new Error('Dish options are not connected.');
  },
  updateGroup: async () => {},
  deleteGroup: async () => {},
  createChoice: async () => {
    throw new Error('Dish options are not connected.');
  },
  updateChoice: async () => {},
  deleteChoice: async () => {},
  setDishGroups: async () => {},
};

export const useMenuOptions = (): MenuOptionsContextType => useContext(MenuOptionsContext) ?? FALLBACK;
