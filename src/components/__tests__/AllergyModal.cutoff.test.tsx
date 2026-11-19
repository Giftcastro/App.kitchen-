import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { AllergyModal } from '../AllergyModal';
import { MENU_ITEMS } from '../../data/mockData';
import { generateWeekdayOptions, shortCutoffLabel } from '../../utils/sastTime';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../../theme/ThemeContext', () => {
  const { lightColors } = require('../../theme');
  return { useTheme: () => ({ theme: lightColors, themeMode: 'light', isDark: false }) };
});

const textOf = (node: renderer.ReactTestInstance): string =>
  node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

// Dish options (v24): none in these tests.
jest.mock('../../context/MenuOptionsContext', () => ({
  useMenuOptions: () => ({ groupsFor: () => [], catalog: { groups: [], links: [] }, isAvailable: true, isLoaded: true, setDishGroups: jest.fn() }),
}));

describe('AllergyModal cutoff notice', () => {
  it('describes the cutoff of the date being ordered, not a fixed 9:00 AM message', () => {
    const dates = generateWeekdayOptions(undefined, 14);
    const open = dates.filter((d) => d.isAvailable && !d.isLocked);
    const target = open[1] || open[0];
    const standardDish = MENU_ITEMS.find((m) => m.menuType === 'standard') || MENU_ITEMS[0];

    let component: renderer.ReactTestRenderer | undefined;
    act(() => {
      component = renderer.create(
        <AllergyModal
          visible
          dish={standardDish}
          availableDates={dates}
          selectedDateOption={target}
          onClose={jest.fn()}
          onConfirm={jest.fn()}
        />
      );
    });

    const message = textOf(component!.root.findByProps({ testID: 'cutoff-notice-message' }));
    expect(message).toContain(target.fullFormattedDate);
    expect(message).toContain(target.cutoffDeadlineFormatted);
    expect(message).not.toContain('earliest available delivery slot');

    const all = textOf(component!.root);
    open.slice(0, 5).forEach((d) => expect(all).toContain(shortCutoffLabel(d)));
  });
});
