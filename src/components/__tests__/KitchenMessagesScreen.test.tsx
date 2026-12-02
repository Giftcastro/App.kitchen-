import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { KitchenMessagesScreen } from '../../screens/KitchenMessagesScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('../../theme/ThemeContext', () => {
  const { lightColors } = require('../../theme');
  return { useTheme: () => ({ theme: lightColors, isDark: false }) };
});

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    currentUser: { id: 'u1', role: 'user', fullName: 'Tamryn Louw', email: 'tamryn@example.com', companyName: 'Acme' },
    updateUserProfile: jest.fn(),
  }),
}));

const mockMarkRead = jest.fn();
jest.mock('../../context/CartContext', () => ({
  useCart: () => ({
    broadcastMessages: [
      {
        id: 'all',
        title: 'Holiday hours',
        body: 'The kitchen is closed on 16 December.',
        targetAudience: 'All Companies',
        sentAt: '2026-11-10T08:00:00Z',
        channel: 'kitchenco',
        recipientCount: 0,
      },
      {
        id: 'acme',
        title: 'New drop-off point',
        body: 'Acme deliveries now go to the 2nd floor pantry.',
        targetAudience: 'Acme',
        sentAt: '2026-11-12T08:00:00Z',
        channel: 'company',
        recipientCount: 0,
      },
      {
        id: 'lunch',
        title: 'Your lunch is on its way',
        body: 'Your meals for Monday, 16 Nov are out for delivery.',
        targetAudience: 'User: Tamryn Louw (tamryn@example.com)',
        deliveryDate: '2026-11-16',
        sentAt: '2026-11-16T08:00:00Z',
        channel: 'me',
        recipientCount: 1,
      },
      {
        id: 'note',
        title: 'Your account',
        body: 'Your company discount has been updated.\nNew orders get it at checkout.\nPaid orders keep their price.\nAsk the kitchen if unsure.',
        targetAudience: 'User: Tamryn Louw (tamryn@example.com)',
        sentAt: '2026-11-11T08:00:00Z',
        channel: 'me',
        recipientCount: 1,
      },
    ],
    readBroadcastIds: ['all'],
    markBroadcastsAsRead: mockMarkRead,
    refreshBroadcasts: jest.fn(),
    orderHistory: [
      { id: 'order-16', targetDeliveryDate: '2026-11-16', status: 'out_for_delivery', createdAt: '2026-11-12', items: [] },
    ],
    corporateAccounts: [],
  }),
}));

// Every rendered string, in order, each in quotes.
const textOf = (tree: renderer.ReactTestRenderer) =>
  tree.root
    .findAllByType(Text)
    .map((t) => `"${([] as unknown[]).concat(t.props.children).join('')}"`)
    .join(' ');

describe('KitchenMessagesScreen', () => {
  it('shows every message in one list, newest first, each with who it was sent to', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<KitchenMessagesScreen onBack={jest.fn()} onOpenLink={jest.fn()} />);
    });
    const json = textOf(tree);
    expect(json).toContain('Kitchen Messages');
    expect(json).toContain('One-way operational updates from head kitchen');
    // No channel switcher any more.
    expect(json).not.toContain('Me (Personal)');
    const tag = (id: string) =>
      tree.root
        .findByProps({ testID: `message-tag-${id}` })
        .findByType(Text).props.children;
    expect(tag('all')).toBe('Everyone');
    expect(tag('acme')).toBe('Your company');
    expect(tag('note')).toBe('Just you');
    expect(json).not.toContain('To:');
    expect(json).not.toContain('tamryn@example.com');

    const order = ['Your lunch is on its way', 'New drop-off point', 'Your account', 'Holiday hours'].map((t) =>
      json.indexOf(t)
    );
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(mockMarkRead).toHaveBeenCalled();
  });

  it('opens the order a delivery message is about', () => {
    const onOpenLink = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<KitchenMessagesScreen onBack={jest.fn()} onOpenLink={onOpenLink} />);
    });
    expect(textOf(tree)).toContain('View this order');
    act(() => {
      tree.root.findByProps({ testID: 'kitchen-message-lunch' }).props.onPress();
    });
    expect(onOpenLink).toHaveBeenCalledWith({ view: 'orders', orderId: 'order-16', deliveryDate: '2026-11-16' });
  });

  it('opens other personal messages in place instead of linking anywhere', () => {
    const onOpenLink = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<KitchenMessagesScreen onBack={jest.fn()} onOpenLink={onOpenLink} />);
    });
    // Short, but four lines: cut at three, so it must offer the rest.
    const note = () => tree.root.findByProps({ testID: 'kitchen-message-note' });
    const noteText = () => note().findAllByType(Text).map((t) => t.props.children).join(' ');
    expect(noteText()).toContain('Show more');
    act(() => {
      note().props.onPress();
    });
    expect(onOpenLink).not.toHaveBeenCalled();
    expect(noteText()).toContain('Show less');
  });
});
