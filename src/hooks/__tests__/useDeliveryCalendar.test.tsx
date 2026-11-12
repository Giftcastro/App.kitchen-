import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { useDeliveryCalendar, resetSelectedDeliveryDate } from '../useDeliveryCalendar';

let menu: ReturnType<typeof useDeliveryCalendar>;
let checkout: ReturnType<typeof useDeliveryCalendar>;
const Menu = () => {
  menu = useDeliveryCalendar();
  return null;
};
const Checkout = () => {
  checkout = useDeliveryCalendar();
  return null;
};

describe('useDeliveryCalendar shared selection', () => {
  let tree: renderer.ReactTestRenderer;

  beforeEach(() => {
    act(() => resetSelectedDeliveryDate());
    act(() => {
      tree = renderer.create(
        <>
          <Menu />
          <Checkout />
        </>
      );
    });
  });

  afterEach(() => {
    act(() => tree.unmount());
  });

  const anotherOpenDay = () =>
    menu.deliveryDates.find(
      (d) => d.isAvailable && !d.isLocked && d.dateString !== menu.firstAvailableDate?.dateString
    )!.dateString;

  it('starts on the first open day', () => {
    expect(menu.selectedDate).toBe(menu.firstAvailableDate?.dateString);
    expect(checkout.selectedDate).toBe(menu.selectedDate);
  });

  it('shows the day picked on the menu at checkout too', () => {
    const day = anotherOpenDay();
    act(() => menu.setSelectedDate(day));
    expect(menu.selectedDate).toBe(day);
    expect(checkout.selectedDate).toBe(day);
  });

  it('goes back to the first open day when the session is reset', () => {
    act(() => menu.setSelectedDate(anotherOpenDay()));
    act(() => resetSelectedDeliveryDate());
    expect(menu.selectedDate).toBe(menu.firstAvailableDate?.dateString);
    expect(checkout.selectedDate).toBe(menu.firstAvailableDate?.dateString);
  });

  it('never lands on a locked day', () => {
    const locked = menu.deliveryDates.find((d) => d.isLocked);
    if (!locked) return; // nothing is locked at this time of day
    act(() => menu.setSelectedDate(locked.dateString));
    expect(menu.selectedDateOption?.isLocked).toBeFalsy();
  });
});
