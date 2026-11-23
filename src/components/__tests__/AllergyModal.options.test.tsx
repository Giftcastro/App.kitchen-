import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { AllergyModal } from '../AllergyModal';
import { MenuItem, OptionGroup } from '../../types';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../../theme/ThemeContext', () => {
  const { lightColors } = require('../../theme');
  return { useTheme: () => ({ theme: lightColors, themeMode: 'light', isDark: false }) };
});

// The dish asks for Bread (required, one) and Extras (optional, up to 2).
const mockGroups: OptionGroup[] = [
  {
    id: 'g-bread', name: 'Bread', minChoices: 1, maxChoices: 1, isActive: true,
    choices: [
      { id: 'c-white', groupId: 'g-bread', name: 'White', priceDelta: 0, isAvailable: true, displayOrder: 1 },
      { id: 'c-brown', groupId: 'g-bread', name: 'Brown', priceDelta: 0, isAvailable: true, displayOrder: 2 },
      { id: 'c-rye', groupId: 'g-bread', name: 'Rye', priceDelta: 5, isAvailable: false, displayOrder: 3 },
    ],
  },
  {
    id: 'g-extras', name: 'Extras', minChoices: 0, maxChoices: 2, isActive: true,
    choices: [{ id: 'c-cheese', groupId: 'g-extras', name: 'Cheese', priceDelta: 10, isAvailable: true, displayOrder: 1 }],
  },
];
jest.mock('../../context/MenuOptionsContext', () => ({
  useMenuOptions: () => ({ groupsFor: () => mockGroups }),
}));

const dish: MenuItem = {
  id: 'sandwich1', categoryId: 'cat_sandwich', name: 'Club Sandwich', description: '', ingredients: '',
  dietaryTags: [], price: 80, prices: { standard: 80 }, menuType: 'chefs_choice', isAvailable: true,
};

const textOf = (node: renderer.ReactTestInstance): string =>
  node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

function renderModal(onConfirm = jest.fn()) {
  let component: renderer.ReactTestRenderer | undefined;
  act(() => {
    component = renderer.create(<AllergyModal visible dish={dish} onClose={jest.fn()} onConfirm={onConfirm} />);
  });
  const root = component!.root;
  // Dismiss the cutoff notice if it shows.
  const gotIt = root.findAll((n) => typeof n.props.onPress === 'function' && /got it|understood|continue/i.test(textOf(n)));
  if (gotIt[0]) act(() => gotIt[0].props.onPress());
  return root;
}

describe('AllergyModal options', () => {
  it('shows each group with its rule, and marks sold-out choices', () => {
    const root = renderModal();
    expect(root.findByProps({ testID: 'option-group-g-bread' })).toBeDefined();
    expect(textOf(root.findByProps({ testID: 'option-group-g-bread' }))).toContain('Required · choose 1');
    expect(textOf(root.findByProps({ testID: 'option-choice-c-rye' }))).toContain('(sold out)');
  });

  it('will not add the meal until the required bread is chosen', () => {
    const onConfirm = jest.fn();
    const root = renderModal(onConfirm);
    act(() => root.findByProps({ testID: 'add-to-basket-button' }).props.onPress());
    expect(onConfirm).not.toHaveBeenCalled();
    expect(textOf(root.findByProps({ testID: 'option-error-g-bread' }))).toBe('Choose your bread.');
  });

  it('adds the meal with the choices and their prices', () => {
    const onConfirm = jest.fn();
    const root = renderModal(onConfirm);
    act(() => root.findByProps({ testID: 'option-choice-c-white' }).props.onPress());
    act(() => root.findByProps({ testID: 'option-choice-c-brown' }).props.onPress()); // one bread only: replaces White
    act(() => root.findByProps({ testID: 'option-choice-c-cheese' }).props.onPress());
    expect(textOf(root.findByProps({ testID: 'add-to-basket-button' }))).toContain('R 90.00');
    act(() => root.findByProps({ testID: 'add-to-basket-button' }).props.onPress());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm.mock.calls[0][6]).toEqual([
      { groupId: 'g-bread', group: 'Bread', choiceId: 'c-brown', choice: 'Brown', price: 0 },
      { groupId: 'g-extras', group: 'Extras', choiceId: 'c-cheese', choice: 'Cheese', price: 10 },
    ]);
  });

  it('ignores a sold-out choice', () => {
    const root = renderModal();
    act(() => root.findByProps({ testID: 'option-choice-c-rye' }).props.onPress());
    act(() => root.findByProps({ testID: 'add-to-basket-button' }).props.onPress());
    expect(textOf(root.findByProps({ testID: 'option-error-g-bread' }))).toBe('Choose your bread.');
  });
});
