import { eatByIso, isMadeAhead, productionIso, shelfLifeDays, shelfLifeGroup, shelfLifeRule } from '../shelfLife';
import { STICKER_SHEET } from '../../services/kitchenExports';
import { PAGE_W, PAGE_H } from '../../services/export';

// The client's production and expiry table (28 Nov 2026). Days are counted from delivery.
describe('shelf life per category', () => {
  it.each([
    // category, produced working days before delivery, EAT BY days after delivery
    ['SALAD BAR', 0, 2],
    ['POKE BOWL', 0, 2],
    ['WRAPS', 0, 2],
    ['SANDWICHES', 0, 2],
    ['RAMEN BOWLS', 0, 2],
    ['BURGER BAR', 0, 1],
    ['HOT DOGS', 0, 1],
    ['Hot Dog Saloon', 0, 1],
    ['SIDES & SAUCES', 0, 1],
    ['STIR FRY', 1, 5],
    ['Stir-Fry', 1, 5],
    ['CIAO ITALY', 1, 5],
    ['FITNESS MEALS', 1, 5],
    ["CHEF'S CHOICE", 1, 5],
    ['CHEFS MEAL OF THE DAY', 1, 5],
    ['VEGAN MEALS', 1, 5],
    ['Vegan Meals (Hot)', 1, 5],
    ['Vegan Meals (Cold)', 1, 5],
  ])('%s: produced %i working day(s) before, eat within %i day(s)', (category, before, days) => {
    expect(shelfLifeRule(category).producedWorkingDaysBefore).toBe(before);
    expect(shelfLifeDays(category)).toBe(days);
  });

  it('applies the vegan rule to vegan salads, poke bowls and sandwiches', () => {
    expect(shelfLifeGroup('VEGAN SALAD')).toBe('madeAhead');
    expect(shelfLifeGroup('VEGAN POKE BOWL')).toBe('madeAhead');
    expect(shelfLifeGroup('VEGAN SANDWICHES')).toBe('madeAhead');
  });

  it("treats Chef's Choice dishes without a category as made ahead", () => {
    expect(shelfLifeGroup('', 'chefs_choice')).toBe('madeAhead');
  });

  it('gives an unknown category the safest rule', () => {
    expect(shelfLifeRule('SUSHI')).toEqual({ producedWorkingDaysBefore: 0, eatWithinDaysOfDelivery: 1 });
  });

  it('counts EAT BY from the delivery day across month ends', () => {
    expect(eatByIso('2026-11-26', 'CIAO ITALY')).toBe('2026-12-01');
    expect(eatByIso('2026-11-30', 'BURGER BAR')).toBe('2026-12-01');
    expect(eatByIso('2026-11-30', 'SANDWICHES')).toBe('2026-12-02');
  });

  it('produces made-ahead meals on the previous working day', () => {
    expect(productionIso('2026-12-02', 'STIR FRY')).toBe('2026-12-01'); // Wed -> Tue
    expect(productionIso('2026-11-30', 'STIR FRY')).toBe('2026-11-27'); // Mon -> Fri
    expect(productionIso('2026-12-17', 'CIAO ITALY')).toBe('2026-12-15'); // 16 Dec is a holiday
    expect(productionIso('2026-11-30', 'SALAD BAR')).toBe('2026-11-30');
    expect(isMadeAhead('FITNESS MEALS')).toBe(true);
    expect(isMadeAhead('WRAPS')).toBe(false);
  });
});

describe('sticker sheet', () => {
  it('fits 24 labels of 64 x 33.9 mm on A4', () => {
    const s = STICKER_SHEET;
    expect(s.PER_PAGE).toBe(24);
    expect(s.LABEL_W / (72 / 25.4)).toBeCloseTo(64, 5);
    expect(s.LABEL_H / (72 / 25.4)).toBeCloseTo(33.9, 5);
    expect(s.MARGIN_X).toBeGreaterThan(0);
    expect(s.MARGIN_Y).toBeGreaterThan(0);
    expect(s.MARGIN_X * 2 + s.COLS * s.LABEL_W + (s.COLS - 1) * s.GAP_X).toBeCloseTo(PAGE_W, 5);
    expect(s.MARGIN_Y * 2 + s.ROWS * s.LABEL_H).toBeCloseTo(PAGE_H, 5);
  });
});
