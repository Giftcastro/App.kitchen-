import React from 'react';
import { ImageStyle, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { ImageWidthPreset, sizedImageUrl } from '../utils/imageSizing';

/**
 * Every picture loaded from the internet goes through this component.
 *
 * It keeps each image in memory and on the device's disk, so an image seen once appears at
 * once the next time, including after the app is closed and reopened, and is not downloaded
 * again. React Native's own Image keeps no disk copy and showed an empty box on every return
 * to a screen.
 */
export interface RemoteImageProps {
  uri?: string | null;
  /** How large the picture is shown. Lets the host send a smaller file. Omit to load as is. */
  size?: ImageWidthPreset;
  /** Style of the picture, or of the box around it when there are children. */
  style?: StyleProp<ViewStyle>;
  /** Extra style for the picture itself when there are children, e.g. rounded corners. */
  imageStyle?: StyleProp<ImageStyle>;
  /** Content drawn over the picture, e.g. a category title. */
  children?: React.ReactNode;
  onError?: () => void;
  /** Load ahead of other pictures on the screen. */
  priority?: 'low' | 'normal' | 'high';
  testID?: string;
  accessibilityLabel?: string;
}

const FADE_MS = 120;

export const RemoteImage: React.FC<RemoteImageProps> = ({
  uri,
  size,
  style,
  imageStyle,
  children,
  onError,
  priority = 'normal',
  testID,
  accessibilityLabel,
}) => {
  const resolved = size ? sizedImageUrl(uri, size) : (uri || '').trim();

  const picture = (pictureStyle: StyleProp<ImageStyle>) =>
    resolved ? (
      <Image
        testID={testID}
        source={{ uri: resolved }}
        style={pictureStyle}
        contentFit="cover"
        cachePolicy="memory-disk"
        // Tells a recycled list row its picture changed, so it never shows the previous one.
        recyclingKey={resolved}
        transition={FADE_MS}
        priority={priority}
        onError={onError ? () => onError() : undefined}
        accessibilityLabel={accessibilityLabel}
      />
    ) : null;

  if (children === undefined) return picture(style as StyleProp<ImageStyle>);

  return (
    <View style={style}>
      {picture([StyleSheet.absoluteFill, imageStyle])}
      {children}
    </View>
  );
};

/** Downloads images ahead of time so they are ready before their screen opens. Never throws. */
export function prefetchRemoteImages(uris: (string | undefined | null)[], size?: ImageWidthPreset): void {
  const urls = Array.from(
    new Set(uris.map((u) => (size ? sizedImageUrl(u, size) : (u || '').trim())).filter((u) => /^https:\/\//i.test(u)))
  );
  if (urls.length === 0) return;
  try {
    Image.prefetch(urls, 'memory-disk').catch(() => {});
  } catch {
    // Prefetching is an optimisation; a failure only means the image loads when first shown.
  }
}
