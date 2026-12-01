import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { COLORS } from '../theme';
import { useReduceMotion } from '../utils/feedback';

export function TallyLogoMark({ width = 36, height = 30 }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 52 44">
      <Path
        d="M9 6V38M20 6V38M31 6V38M42 6V38"
        stroke="#FFFFFF"
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M3 32L49 12"
        stroke={COLORS.marigold}
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

export function MainArrowIcon({ color = COLORS.marigold }) {
  return (
    <Svg width={20} height={16} viewBox="0 0 22 18">
      <Path d="M1 9H20M12 1l8 8-8 8" fill="none" stroke={color} strokeWidth={2.5} />
    </Svg>
  );
}

export function MainTickIcon({ color = COLORS.marigold }) {
  return (
    <Svg width={20} height={16} viewBox="0 0 20 16">
      <Path d="M2 8l5 5L18 2" fill="none" stroke={color} strokeWidth={2.5} />
    </Svg>
  );
}

export function PlusIcon({ color = COLORS.primary, size = 18 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 5v14M5 12h14" fill="none" stroke={color} strokeWidth={2.2} />
    </Svg>
  );
}

export function BackArrowIcon({ color = '#FFFFFF', size = 22 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M15 5l-7 7 7 7" fill="none" stroke={color} strokeWidth={3} />
    </Svg>
  );
}

export function SlipShareIcon({ color = COLORS.primary, size = 18 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 15V3M7 8l5-5 5 5M5 13v8h14v-8"
        fill="none"
        stroke={color}
        strokeWidth={2}
      />
    </Svg>
  );
}

export function SpinnerArcIcon({ size = 20, trackColor = COLORS.headerRing, arcColor = COLORS.marigold }) {
  const spin = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (reduceMotion) {
      spin.setValue(0);
      return;
    }
    const anim = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 850,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      })
    );
    anim.start();
    return () => anim.stop();
  }, [reduceMotion, spin]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
      <Svg width={size} height={size} viewBox="0 0 22 22">
        <Circle cx={11} cy={11} r={8} fill="none" stroke={trackColor} strokeWidth={3} />
        <Path d="M11 3a8 8 0 0 1 8 8" fill="none" stroke={arcColor} strokeWidth={3} />
      </Svg>
    </Animated.View>
  );
}
