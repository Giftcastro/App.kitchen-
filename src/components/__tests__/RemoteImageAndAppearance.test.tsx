import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { RemoteImage, prefetchRemoteImages } from '../RemoteImage';
import { AppearanceModePicker } from '../AppearanceModePicker';
import { ThemeProvider, useTheme } from '../../theme/ThemeContext';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

let mockDeviceScheme: 'light' | 'dark' | null = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockDeviceScheme,
}));

const UNSPLASH = 'https://images.unsplash.com/photo-1?w=1200&q=80';

const create = (element: React.ReactElement): renderer.ReactTestRenderer => {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
};

describe('RemoteImage', () => {
  it('keeps pictures in memory and on disk, at the size the screen needs', () => {
    const tree = create(<RemoteImage uri={UNSPLASH} size="banner" style={{ height: 120 }} />);
    const image = tree.root.findByType(Image);
    expect(image.props.cachePolicy).toBe('memory-disk');
    expect(image.props.source).toEqual({ uri: 'https://images.unsplash.com/photo-1?auto=format&fit=crop&q=70&w=800' });
    expect(image.props.contentFit).toBe('cover');
  });

  it('draws its children over the picture', () => {
    const tree = create(
      <RemoteImage uri={UNSPLASH} size="banner" style={{ height: 120 }}>
        <Text>Ciao Italy</Text>
      </RemoteImage>
    );
    expect(tree.root.findByType(Image)).toBeTruthy();
    expect(tree.root.findByType(Text).props.children).toBe('Ciao Italy');
  });

  it('loads a link untouched when no size is given, and reports a failure', () => {
    const onError = jest.fn();
    const tree = create(<RemoteImage uri="https://cdn.example/a.jpg?v=2" onError={onError} />);
    const image = tree.root.findByType(Image);
    expect(image.props.source).toEqual({ uri: 'https://cdn.example/a.jpg?v=2' });
    image.props.onError({ error: 'not found' });
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('draws nothing for a missing link', () => {
    expect(create(<RemoteImage uri={undefined} />).toJSON()).toBeNull();
  });

  it('prefetches each secure link once and ignores anything else', () => {
    const prefetch = jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
    prefetchRemoteImages([UNSPLASH, UNSPLASH, '', null, 'javascript:alert(1)', 'http://plain.example/a.jpg'], 'banner');
    expect(prefetch).toHaveBeenCalledTimes(1);
    expect(prefetch).toHaveBeenCalledWith(['https://images.unsplash.com/photo-1?auto=format&fit=crop&q=70&w=800'], 'memory-disk');
    prefetch.mockRestore();
  });

  it('never fails the app when prefetching fails', () => {
    const prefetch = jest.spyOn(Image, 'prefetch').mockImplementation(() => {
      throw new Error('no cache');
    });
    expect(() => prefetchRemoteImages([UNSPLASH], 'banner')).not.toThrow();
    prefetch.mockRestore();
  });
});

describe('light, dark, or match the device', () => {
  let seen: ReturnType<typeof useTheme>;
  const Probe = () => {
    seen = useTheme();
    return null;
  };
  const App = () => (
    <ThemeProvider>
      <Probe />
      <AppearanceModePicker />
    </ThemeProvider>
  );
  const mount = async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<App />);
    });
    return tree;
  };
  const press = async (tree: renderer.ReactTestRenderer, mode: string) =>
    act(async () => tree.root.findAll((n) => n.props.testID === `appearance-${mode}` && n.props.onPress)[0].props.onPress());

  beforeEach(async () => {
    await AsyncStorage.clear();
    mockDeviceScheme = 'light';
  });

  it('follows the device until the person chooses otherwise', async () => {
    mockDeviceScheme = 'dark';
    await mount();
    expect(seen.themeMode).toBe('system');
    expect(seen.isDark).toBe(true);
  });

  it('changes with the device while on Match Device', async () => {
    const tree = await mount();
    expect(seen.isDark).toBe(false);
    mockDeviceScheme = 'dark';
    await act(async () => tree.update(<App />));
    expect(seen.isDark).toBe(true);
  });

  it('stays on a manual choice whatever the device is set to, and remembers it', async () => {
    const tree = await mount();
    await press(tree, 'dark');
    expect(seen.themeMode).toBe('dark');
    expect(seen.isDark).toBe(true);
    mockDeviceScheme = 'light';
    await act(async () => tree.update(<App />));
    expect(seen.isDark).toBe(true);
    expect(await AsyncStorage.getItem('@kitchen_co_theme_preference')).toBe('dark');

    act(() => tree.unmount());
    await mount();
    expect(seen.themeMode).toBe('dark');
  });

  it('can go back to following the device', async () => {
    const tree = await mount();
    await press(tree, 'dark');
    await press(tree, 'system');
    expect(seen.themeMode).toBe('system');
    expect(seen.isDark).toBe(false);
    expect(await AsyncStorage.getItem('@kitchen_co_theme_preference')).toBe('system');
  });

  it('marks the chosen option and says what is happening', async () => {
    const tree = await mount();
    const selected = () =>
      Array.from(
        new Set(
          tree.root
            .findAll((n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityState?.selected && n.props.onPress)
            .map((n) => n.props.testID)
        )
      );
    expect(selected()).toEqual(['appearance-system']);
    const text = () => tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join('')).join(' ');
    expect(text()).toContain('Following this device, which is set to light');
    await press(tree, 'light');
    expect(selected()).toEqual(['appearance-light']);
    expect(text()).toContain('Always light');
  });
});
