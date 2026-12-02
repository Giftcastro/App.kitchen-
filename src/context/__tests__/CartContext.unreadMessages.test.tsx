import React from 'react';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CartProvider, useCart } from '../CartContext';
import { BroadcastNotification } from '../../types';
import { fetchBroadcastMessagesFromDb, fetchSavedCartFromDb } from '../../services/supabaseDataService';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('../../config/supabase', () => ({
  isSupabaseConfigured: () => false,
  supabase: { channel: jest.fn(), removeChannel: jest.fn(), from: jest.fn() },
}));
jest.mock('../../services/supabaseDataService');

let mockUser: { id: string; role: string; companyId?: string; companyName?: string } | null;
jest.mock('../AuthContext', () => ({
  useAuth: () => ({ currentUser: mockUser }),
}));

const message = (id: string, channel: BroadcastNotification['channel']): BroadcastNotification => ({
  id,
  title: `Message ${id}`,
  body: 'Body',
  targetAudience: channel === 'kitchenco' ? 'all' : channel === 'company' ? 'Test Co' : 'User: Ann (ann@test.co)',
  recipientCount: 1,
  sentAt: `2026-12-0${id}T08:00:00Z`,
  channel,
});

// Three to everyone, four to the customer's company, one to the customer alone.
const SEVEN = [
  message('1', 'kitchenco'),
  message('2', 'kitchenco'),
  message('3', 'kitchenco'),
  message('4', 'company'),
  message('5', 'company'),
  message('6', 'company'),
  message('7', 'me'),
];

let cart: ReturnType<typeof useCart>;
const Capture = () => {
  cart = useCart();
  return null;
};
const App = () => (
  <CartProvider>
    <Capture />
  </CartProvider>
);

describe('Kitchen Messages unread count', () => {
  let tree: renderer.ReactTestRenderer;

  const signInAs = async (id: string, role: string) => {
    mockUser = { id, role, companyId: 'company-1', companyName: 'Test Co' };
    await act(async () => {
      tree.update(<App />);
    });
  };
  const inboxHas = async (messages: BroadcastNotification[]) => {
    (fetchBroadcastMessagesFromDb as jest.Mock).mockResolvedValue(messages);
    await act(async () => {
      await cart.refreshBroadcasts();
    });
  };
  const openInbox = async () => {
    await act(async () => {
      await cart.markBroadcastsAsRead();
    });
  };

  beforeEach(async () => {
    (fetchSavedCartFromDb as jest.Mock).mockResolvedValue({ status: 'unavailable' });
    await AsyncStorage.clear();
    mockUser = { id: 'customer', role: 'user', companyId: 'company-1', companyName: 'Test Co' };
    await act(async () => {
      tree = renderer.create(<App />);
    });
  });

  afterEach(() => {
    act(() => tree.unmount());
  });

  it('counts only the new message after someone else opened the inbox on the same device', async () => {
    await inboxHas(SEVEN);
    await openInbox();
    expect(cart.unreadBroadcastCount).toBe(0);

    // An admin signs in on the same phone; their inbox shows only the messages to everyone.
    await signInAs('admin', 'admin');
    await inboxHas(SEVEN);
    await openInbox();

    await signInAs('customer', 'user');
    await inboxHas([...SEVEN, message('8', 'company')]);

    expect(cart.unreadBroadcastCount).toBe(1);
  });

  it('keeps earlier messages read when the inbox is opened while showing fewer of them', async () => {
    await inboxHas(SEVEN);
    await openInbox();

    await inboxHas(SEVEN.slice(0, 3));
    await openInbox();

    await inboxHas([...SEVEN, message('8', 'kitchenco')]);
    expect(cart.unreadBroadcastCount).toBe(1);
  });
});
