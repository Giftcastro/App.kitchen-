import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { initialsFor, resolveAvatarUri } from '../services/avatars';

interface ProfileAvatarProps {
  avatarUrl?: string;
  name?: string;
  email?: string;
  size?: number;
  style?: ViewStyle;
}

/** The customer's photo, or their initials when there is none or it fails to load. */
export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({ avatarUrl, name, email, size = 68, style }) => {
  const { theme } = useTheme();
  const [uri, setUri] = useState<string | undefined>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    setUri(undefined);
    resolveAvatarUri(avatarUrl).then((resolved) => {
      if (alive) setUri(resolved);
    });
    return () => {
      alive = false;
    };
  }, [avatarUrl]);

  const circle = { width: size, height: size, borderRadius: size / 2 };

  return (
    <View
      testID="profile-avatar"
      style={[styles.base, circle, { backgroundColor: theme.primaryMuted }, style]}
    >
      {uri && !failed ? (
        <Image
          testID="profile-avatar-image"
          source={{ uri }}
          style={circle}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Text testID="profile-avatar-initials" style={[styles.initials, { color: theme.primary, fontSize: size * 0.36 }]}>
          {initialsFor(name, email)}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: {
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
