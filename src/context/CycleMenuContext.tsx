/**
 * The Chef's Choice cycle and the dietary tag list, shared by the customer menu and the
 * admin editor (migration v21).
 *
 * The database decides every rule; this context mirrors the same rules so the screens can
 * say in advance what is locked, and shows the database's message when something is refused.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  CycleDayDish,
  CycleDish,
  CycleWeek,
  DietaryTagDef,
  MenuCategory,
  MenuItem,
  Weekday,
  WEEKDAY_NAMES,
} from '../types';
import { useAuth } from './AuthContext';
import { supabase, isSupabaseConfigured } from '../config/supabase';
import { EIGHT_WEEK_CYCLE_DATA, INITIAL_CYCLE_WEEKS } from '../data/mockData';
import {
  CycleDishInput,
  CycleMenuSnapshot,
  addCycleDishInDb,
  addCycleWeekInDb,
  addDietaryTagInDb,
  deleteCycleDishInDb,
  deleteDietaryTagInDb,
  fetchCycleMenuFromDb,
  moveCycleWeekInDb,
  placeCycleDishInDb,
  removeCycleDishPlacementInDb,
  removeCycleWeekInDb,
  setNextCycleWeekInDb,
  updateCycleDishInDb,
  updateCycleWeekDetailsInDb,
  updateDietaryTagInDb,
} from '../services/cycleMenuService';
import {
  CycleScheduleEntry,
  cycleWeekForDate,
  firstEditableMonday,
  lockedWeekIds,
  orderedActiveWeeks,
  weekLabel,
} from '../utils/cycleWeek';
import { buildChefsChoiceDishes } from '../utils/chefsChoice';
import { formatDateISO, getNowInSAST } from '../utils/sastTime';

export const DEFAULT_DIETARY_TAGS = [
  'Halaal',
  'Vegetarian',
  'Vegan',
  'Gluten-Free',
  'Dairy-Free',
  'Low Carb',
  'Nut-Free',
  'High-Protein',
];

const SLOT_CATEGORY: Record<string, string> = {
  main_meal: 'cat_chefs_main',
  vegetarian_meal: 'cat_chefs_veg',
  healthy_meal: 'cat_chefs_healthy',
  curry_of_the_day: 'cat_chefs_curry',
  gourmet_sandwich: 'cat_chefs_sandwich',
};

/** The built-in sample cycle, used only when there is no database (offline development). */
export function sampleCycleMenu(): CycleMenuSnapshot {
  const weeks: CycleWeek[] = INITIAL_CYCLE_WEEKS.map((w) => ({
    id: w.weekNumber,
    position: w.weekNumber,
    title: w.title,
    description: w.description,
    isActive: true,
  }));
  const dishes: CycleDish[] = [];
  const placements: CycleDayDish[] = [];
  for (const week of EIGHT_WEEK_CYCLE_DATA) {
    for (const day of week.days) {
      Object.entries(SLOT_CATEGORY).forEach(([field, categoryId], order) => {
        const name = String((day as any)[field] || '').trim();
        if (!name) return;
        const id = `sample_${week.week}_${day.day}_${order}`;
        dishes.push({
          id,
          name,
          description: '',
          ingredients: '',
          dietaryTags: [],
          priceRegular: 85,
          isAvailable: true,
          isDeleted: false,
        });
        placements.push({ id, weekId: week.week, dayName: day.day, categoryId, dishId: id, displayOrder: order });
      });
    }
  }
  return {
    weeks,
    schedule: [],
    dishes,
    placements,
    dietaryTags: DEFAULT_DIETARY_TAGS.map((name, i) => ({ id: name, name, displayOrder: i + 1, isActive: true })),
  };
}

interface CycleMenuContextType {
  isLoaded: boolean;
  weeks: CycleWeek[];
  /** Active weeks in rotation order. */
  activeWeeks: CycleWeek[];
  schedule: CycleScheduleEntry[];
  dishes: CycleDish[];
  placements: CycleDayDish[];
  dietaryTags: DietaryTagDef[];
  /** Tag names admins can pick, in order. */
  activeDietaryTagNames: string[];

  getWeekIdForDate: (dateString: string) => number | null;
  /** "Week 3" for a week id. */
  labelForWeek: (weekId: number | null) => string;
  /** Week ids customers can already see; their dishes per day cannot change. */
  lockedWeeks: Set<number>;
  /** YYYY-MM-DD: the first Monday customers cannot see, where structural changes apply. */
  firstEditableMonday: string;
  chefsDishesForDate: (dateString: string, categories: MenuCategory[]) => MenuItem[];

  refresh: () => Promise<void>;

  // Admin. Each throws with the database's reason if refused.
  setNextWeek: (weekId: number) => Promise<string>;
  addWeek: (title: string, description: string, copyFromWeekId?: number) => Promise<number>;
  removeWeek: (weekId: number) => Promise<string>;
  moveWeek: (weekId: number, direction: -1 | 1) => Promise<string>;
  updateWeekDetails: (weekId: number, title: string, description: string) => Promise<void>;
  addDish: (dish: CycleDishInput) => Promise<CycleDish>;
  updateDish: (id: string, updates: Partial<CycleDishInput>) => Promise<void>;
  deleteDish: (id: string) => Promise<void>;
  placeDish: (weekId: number, dayName: Weekday, categoryId: string, dishId: string) => Promise<void>;
  removePlacement: (placementId: string) => Promise<void>;
  addDietaryTag: (name: string) => Promise<void>;
  updateDietaryTag: (id: string, updates: { name?: string; isActive?: boolean }) => Promise<void>;
  deleteDietaryTag: (id: string) => Promise<void>;
}

const CycleMenuContext = createContext<CycleMenuContextType | undefined>(undefined);

const OFFLINE_MESSAGE = 'The menu database is not connected, so this change cannot be saved.';

export const CycleMenuProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  // With a database, nothing shows until it loads: sample dishes must never reach customers.
  const [data, setData] = useState<CycleMenuSnapshot>(() =>
    isSupabaseConfigured()
      ? { weeks: [], schedule: [], dishes: [], placements: [], dietaryTags: [] }
      : sampleCycleMenu()
  );
  const [isLoaded, setIsLoaded] = useState(false);
  // Lock state follows the clock: re-check every minute so 09:00 cutoffs show on time.
  const [clock, setClock] = useState(() => getNowInSAST().getTime());
  const loadSeq = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++loadSeq.current;
    const fresh = await fetchCycleMenuFromDb();
    if (seq !== loadSeq.current) return; // a newer load finished first
    if (fresh) setData(fresh);
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (!currentUser?.id) return;
    refresh().catch((e) => console.warn('Error loading the Chef\'s Choice cycle:', e));
  }, [currentUser?.id, refresh]);

  useEffect(() => {
    const timer = setInterval(() => setClock(getNowInSAST().getTime()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Live updates: any change to the cycle reloads it (a few small tables).
  useEffect(() => {
    if (!isSupabaseConfigured() || !currentUser?.id) return;
    let pending: ReturnType<typeof setTimeout> | null = null;
    const reload = () => {
      if (pending) clearTimeout(pending);
      pending = setTimeout(() => refresh().catch(() => {}), 300);
    };
    let channel = supabase.channel(`realtime:cycle_menu_${currentUser.id}`);
    for (const table of ['cycle_weeks', 'cycle_schedule', 'cycle_dishes', 'cycle_day_dishes', 'dietary_tags']) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, reload);
    }
    channel.subscribe();
    return () => {
      if (pending) clearTimeout(pending);
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, refresh]);

  const { weeks, schedule, dishes, placements, dietaryTags } = data;
  const activeWeeks = useMemo(() => orderedActiveWeeks(weeks), [weeks]);
  const now = useMemo(() => new Date(clock), [clock]);
  const lockedWeeks = useMemo(() => lockedWeekIds(schedule, weeks, now), [schedule, weeks, now]);
  const editableMonday = useMemo(() => firstEditableMonday(now), [now]);

  const getWeekIdForDate = useCallback(
    (dateString: string) => cycleWeekForDate(schedule, weeks, dateString || formatDateISO(getNowInSAST())),
    [schedule, weeks]
  );
  const labelForWeek = useCallback((weekId: number | null) => weekLabel(weeks, weekId), [weeks]);
  const chefsDishesForDate = useCallback(
    (dateString: string, categories: MenuCategory[]) =>
      buildChefsChoiceDishes(getWeekIdForDate(dateString), dateString, placements, dishes, categories),
    [getWeekIdForDate, placements, dishes]
  );

  const activeDietaryTagNames = useMemo(
    () =>
      dietaryTags.length === 0
        ? DEFAULT_DIETARY_TAGS
        : dietaryTags
            .filter((t) => t.isActive)
            .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))
            .map((t) => t.name),
    [dietaryTags]
  );

  /** Runs a change against the database, then reloads so every screen shows the result. */
  const write = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T> => {
      if (!isSupabaseConfigured()) throw new Error(OFFLINE_MESSAGE);
      try {
        return await action();
      } finally {
        await refresh().catch(() => {});
      }
    },
    [refresh]
  );

  const value: CycleMenuContextType = {
    isLoaded,
    weeks,
    activeWeeks,
    schedule,
    dishes,
    placements,
    dietaryTags,
    activeDietaryTagNames,
    getWeekIdForDate,
    labelForWeek,
    lockedWeeks,
    firstEditableMonday: editableMonday,
    chefsDishesForDate,
    refresh,
    setNextWeek: (weekId) => write(() => setNextCycleWeekInDb(weekId)),
    addWeek: (title, description, copyFrom) => write(() => addCycleWeekInDb(title, description, copyFrom)),
    removeWeek: (weekId) => write(() => removeCycleWeekInDb(weekId)),
    moveWeek: (weekId, direction) => write(() => moveCycleWeekInDb(weekId, direction)),
    updateWeekDetails: (weekId, title, description) => write(() => updateCycleWeekDetailsInDb(weekId, title, description)),
    addDish: (dish) => write(() => addCycleDishInDb(dish)),
    updateDish: (id, updates) => write(() => updateCycleDishInDb(id, updates)),
    deleteDish: (id) => write(() => deleteCycleDishInDb(id)),
    placeDish: (weekId, dayName, categoryId, dishId) =>
      write(async () => {
        const order = placements.filter(
          (p) => p.weekId === weekId && p.dayName === dayName && p.categoryId === categoryId
        ).length;
        await placeCycleDishInDb(weekId, dayName, categoryId, dishId, order + 1);
      }),
    removePlacement: (placementId) => write(() => removeCycleDishPlacementInDb(placementId)),
    addDietaryTag: (name) =>
      write(async () => {
        await addDietaryTagInDb(name, Math.max(0, ...dietaryTags.map((t) => t.displayOrder)) + 1);
      }),
    updateDietaryTag: (id, updates) => write(() => updateDietaryTagInDb(id, updates)),
    deleteDietaryTag: (id) => write(() => deleteDietaryTagInDb(id)),
  };

  return <CycleMenuContext.Provider value={value}>{children}</CycleMenuContext.Provider>;
};

export const useCycleMenu = (): CycleMenuContextType => {
  const context = useContext(CycleMenuContext);
  if (!context) throw new Error('useCycleMenu must be used within a CycleMenuProvider');
  return context;
};

export { WEEKDAY_NAMES };
