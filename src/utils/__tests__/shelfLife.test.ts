import { eatByIso, shelfLifeDays, shelfLifeGroup } from '../shelfLife';
import { STICKER_SHEET } from '../../services/kitchenExports';
import { PAGE_W, PAGE_H } from '../../services/export';

describe('shelf life per category', () => {
  it.each([
    ['BURGER BAR', 2],
    ['Hot Dog Saloon', 2],
    ['SANDWICHES', 3],
    ['WRAPS', 3],
    ['SALAD BAR', 3],
    ['POKE BOWL', 3],
    ['CIAO ITALY', 6],
    ["CHEF'S SPECIALITIES", 6],
    ['RAMEN BOWLS', 6],
    ['SOUPS', 6],
    ['STIR FRY', 6],
    ['FROM THE OCEAN', 6],
  ])('%s keeps %i days', (category, days) => {
    expect(shelfLifeDays(category)).toBe(days);
  });

  it('treats Chef\'s Choice dishes without a category as hot meals', () => {
    expect(shelfLifeGroup('', 'chefs_choice')).toBe('hot');
  });

  it('gives an unknown category the shortest life', () => {
    expect(shelfLifeDays('SUSHI')).toBe(2);
  });

  it('counts from the production day across month ends', () => {
    expect(eatByIso('2026-11-26', 'CIAO ITALY')).toBe('2026-12-02');
    expect(eatByIso('2026-11-30', 'BURGER BAR')).toBe('2026-12-02');
    expect(eatByIso('2026-11-19', 'SANDWICHES')).toBe('2026-11-22');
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
