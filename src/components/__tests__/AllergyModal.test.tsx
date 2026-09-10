import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { AllergyModal } from '../AllergyModal';
import { MENU_ITEMS } from '../../data/mockData';

// Mock vector icons
jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

// Mock useTheme
jest.mock('../../theme/ThemeContext', () => {
  const { lightColors } = require('../../theme');
  return {
    useTheme: () => ({
      theme: lightColors,
      themeMode: 'light',
      isDark: false,
    }),
  };
});

describe('AllergyModal', () => {
  it('renders without error when dish is initially null and then updated', () => {
    let component: renderer.ReactTestRenderer | undefined;
    act(() => {
      component = renderer.create(
        <AllergyModal
          visible={false}
          dish={null}
          onClose={jest.fn()}
          onConfirm={jest.fn()}
        />
      );
    });

    expect(component?.toJSON()).toBeNull();

    // Update props to simulate user tapping "Add" on a meal
    act(() => {
      component?.update(
        <AllergyModal
          visible={true}
          dish={MENU_ITEMS[0]}
          onClose={jest.fn()}
          onConfirm={jest.fn()}
        />
      );
    });

    expect(component?.toJSON()).toBeTruthy();
  });
});
