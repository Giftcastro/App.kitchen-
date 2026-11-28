import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { DeliveryPointPickerModal } from '../DeliveryPointPickerModal';
import { INITIAL_CORPORATE_ACCOUNTS } from '../../data/mockData';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../../theme/ThemeContext', () => {
  const { darkColors } = require('../../theme');
  return { useTheme: () => ({ theme: darkColors, themeMode: 'dark', isDark: true }) };
});

const betway = INITIAL_CORPORATE_ACCOUNTS.find((c) => c.companyName === 'Betway')!;
const ecogra = INITIAL_CORPORATE_ACCOUNTS.find((c) => c.companyName === 'eCOGRA')!;

const texts = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

const press = async (tree: renderer.ReactTestRenderer, label: string) => {
  const button = tree.root
    .findAllByType(TouchableOpacity)
    .find((b) => b.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === label));
  if (!button) throw new Error(`No button "${label}"`);
  await act(async () => {
    await button.props.onPress();
  });
};

const render = (props: Partial<React.ComponentProps<typeof DeliveryPointPickerModal>> = {}) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <DeliveryPointPickerModal
        visible
        company={betway}
        currentLocationName="Betway JHB"
        currentFloor="1st Floor Delivery"
        onSave={jest.fn(async () => ({ ok: true }))}
        onClose={jest.fn()}
        {...props}
      />
    );
  });
  return tree;
};

describe('DeliveryPointPickerModal', () => {
  it('shows only the company sites and the floors of the chosen site', () => {
    const tree = render();
    const shown = texts(tree);
    expect(shown).toEqual(expect.arrayContaining([
      'Betway JHB • Melrose Arch',
      'Betway PTA • Raging River Office Park',
      '1st Floor Delivery',
      '3rd Floor Delivery',
    ]));
    expect(shown.join(' ')).not.toContain('eCOGRA');
  });

  it('saves the 3rd floor at JHB', async () => {
    const onSave = jest.fn(async () => ({ ok: true }));
    const onClose = jest.fn();
    const tree = render({ onSave, onClose });
    await press(tree, '3rd Floor Delivery');
    await press(tree, 'Save delivery point');
    expect(onSave).toHaveBeenCalledWith('Betway JHB', '3rd Floor Delivery');
    expect(onClose).toHaveBeenCalled();
  });

  it('drops the JHB floors when switching to PTA, which has no floor choice', async () => {
    const onSave = jest.fn(async () => ({ ok: true }));
    const tree = render({ onSave });
    await press(tree, 'Betway PTA • Raging River Office Park');
    expect(texts(tree)).not.toContain('3rd Floor Delivery');
    expect(texts(tree).join(' ')).toContain('There is no floor to choose at this site.');
    await press(tree, 'Save delivery point');
    expect(onSave).toHaveBeenCalledWith('Betway PTA', 'Betway PTA');
  });

  it('shows the reason when the database refuses, and stays open', async () => {
    const onClose = jest.fn();
    const tree = render({
      onClose,
      onSave: jest.fn(async () => ({ ok: false, error: 'Choose one of the floors at your delivery site' })),
    });
    await press(tree, 'Save delivery point');
    expect(texts(tree)).toContain('Choose one of the floors at your delivery site');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a single-site company without floors has no site list', () => {
    const tree = render({ company: ecogra, currentLocationName: 'eCOGRA Rosebank', currentFloor: 'eCOGRA Rosebank' });
    expect(texts(tree)).not.toContain('SITE');
    expect(texts(tree)).toContain('eCOGRA Rosebank • North Tower');
  });
});
