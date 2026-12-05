import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { DeliveryDateModal } from '../DeliveryDateModal';
import { generateWeekdayOptions } from '../../utils/sastTime';

// Mock vector icons
jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

// Mock expo-blur
jest.mock('expo-blur', () => ({
  BlurView: 'BlurView',
}));

// Mock useTheme hook
jest.mock('../../theme/ThemeContext', () => {
  const { darkColors } = require('../../theme');
  return {
    useTheme: () => ({
      theme: darkColors,
      themeMode: 'dark',
      isDark: true,
    }),
  };
});

describe('DeliveryDateModal Component', () => {
  // Reference date: Friday Sep 4, 2026 at 8:00 AM (so next 10 days are available)
  const mockOptions = generateWeekdayOptions(new Date(2026, 8, 4, 8, 0, 0), 10);

  it('renders modal with weekday options', () => {
    let component: renderer.ReactTestRenderer | undefined;
    act(() => {
      component = renderer.create(
        <DeliveryDateModal
          visible={true}
          selectedDate="2026-09-07"
          deliveryDates={mockOptions}
          onConfirm={jest.fn()}
          onClose={jest.fn()}
        />
      );
    });

    expect(component).toBeDefined();
    const tree = component?.toJSON();
    expect(tree).toBeTruthy();
  });

  it('selects date and calls onConfirm with chosen date', () => {
    const onConfirmMock = jest.fn();
    let component: renderer.ReactTestRenderer | undefined;
    act(() => {
      component = renderer.create(
        <DeliveryDateModal
          visible={true}
          selectedDate="2026-09-07"
          deliveryDates={mockOptions}
          onConfirm={onConfirmMock}
          onClose={jest.fn()}
        />
      );
    });

    const root = component?.root;
    // Find the second available weekday card
    const targetDate = mockOptions[1].dateString;
    const targetPill = root?.findByProps({ testID: `date-pill-${targetDate}` });

    expect(targetPill).toBeDefined();
    act(() => {
      targetPill?.props.onPress();
    });

    const confirmButton = root?.findByProps({ testID: 'confirm-date-button' });
    expect(confirmButton).toBeDefined();
    act(() => {
      confirmButton?.props.onPress();
    });

    expect(onConfirmMock).toHaveBeenCalledWith(targetDate);
  });

  const renderModal = (extra: { onSkip?: () => void; onViewOrders?: () => void; fullScreen?: boolean } = {}) => {
    let component: renderer.ReactTestRenderer | undefined;
    act(() => {
      component = renderer.create(
        <DeliveryDateModal
          visible={true}
          selectedDate="2026-09-07"
          deliveryDates={mockOptions}
          onConfirm={jest.fn()}
          onClose={jest.fn()}
          {...extra}
        />
      );
    });
    return component!.root;
  };

  it('shows only Confirm when opened from the calendar icon', () => {
    const root = renderModal();
    expect(root.findAllByProps({ testID: 'skip-date-button' })).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'view-orders-button' })).toHaveLength(0);
    expect(root.findByProps({ testID: 'confirm-date-button' })).toBeDefined();
  });

  it('offers Skip and Orders on the first prompt and calls each one', () => {
    const onSkip = jest.fn();
    const onViewOrders = jest.fn();
    const root = renderModal({ onSkip, onViewOrders });

    act(() => root.findByProps({ testID: 'skip-date-button' }).props.onPress());
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onViewOrders).not.toHaveBeenCalled();

    act(() => root.findByProps({ testID: 'view-orders-button' }).props.onPress());
    expect(onViewOrders).toHaveBeenCalledTimes(1);
  });

  it('uses the brand logo component rather than a pasted image', () => {
    const root = renderModal();
    const { BrandLogo } = require('../BrandLogo');
    expect(root.findAllByType(BrandLogo).length).toBeGreaterThan(0);
  });

  it('fills the screen for the prompt after signing in, without the close button', () => {
    const root = renderModal({ fullScreen: true, onSkip: jest.fn(), onViewOrders: jest.fn() });
    expect(root.findAllByProps({ testID: 'delivery-date-fullscreen' }).length).toBeGreaterThan(0);
    expect(root.findByType(require('react-native').Modal).props.transparent).toBeFalsy();
    expect(root.findByProps({ testID: 'confirm-date-button' })).toBeDefined();
    expect(root.findByProps({ testID: 'skip-date-button' })).toBeDefined();
  });

  it('is a card over the app when opened from the calendar icon', () => {
    const root = renderModal();
    expect(root.findAllByProps({ testID: 'delivery-date-fullscreen' })).toHaveLength(0);
  });

  it('keeps the full-screen layout while closing', () => {
    const props = { selectedDate: '2026-09-07', deliveryDates: mockOptions, onConfirm: jest.fn(), onClose: jest.fn(), onSkip: jest.fn() };
    let component: renderer.ReactTestRenderer | undefined;
    act(() => {
      component = renderer.create(<DeliveryDateModal visible={true} fullScreen={true} {...props} />);
    });
    act(() => {
      component!.update(<DeliveryDateModal visible={false} fullScreen={false} {...props} />);
    });
    // Still the full-screen Modal (not the transparent card) during the closing fade.
    const { Modal } = require('react-native');
    expect(component!.root.findByType(Modal).props.transparent).toBeFalsy();
  });
});
