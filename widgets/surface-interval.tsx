import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, frame, lineLimit, monospacedDigit, multilineTextAlignment, padding } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';

/** Times are milliseconds since 1970. */
export type SurfaceIntervalProps = {
  site: string;
  endedAt: number;
  clearAt: number;
};

const SurfaceInterval = (props: SurfaceIntervalProps, env: LiveActivityEnvironment) => {
  'widget';
  const cyan = '#4fd6e0';
  const sand = '#f4c86a';
  const muted = '#8fb3c4';
  const since = new Date(props.endedAt);
  const clear = new Date(props.clearAt);
  return {
    banner: (
      <HStack spacing={12} modifiers={[padding({ all: 14 })]}>
        <Image systemName="water.waves" size={26} color={cyan} />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(muted)]}>Surface interval</Text>
          <Text modifiers={[font({ size: 15, weight: 'semibold' }), lineLimit(1)]}>{props.site || 'Your last dive'}</Text>
        </VStack>
        <Spacer />
        <VStack alignment="trailing" spacing={2}>
          <Text date={since} dateStyle="timer" modifiers={[font({ size: 26, weight: 'bold', design: 'rounded' }), monospacedDigit(), multilineTextAlignment('trailing'), foregroundStyle(cyan)]} />
          <HStack spacing={3}>
            <Text modifiers={[font({ size: 12 }), foregroundStyle(sand)]}>Fly after</Text>
            <Text date={clear} dateStyle="time" modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(sand)]} />
          </HStack>
        </VStack>
      </HStack>
    ),
    compactLeading: <Image systemName="water.waves" color={cyan} />,
    compactTrailing: (
      <Text date={since} dateStyle="timer" modifiers={[monospacedDigit(), foregroundStyle(cyan), frame({ maxWidth: 56 }), multilineTextAlignment('trailing')]} />
    ),
    minimal: <Image systemName="water.waves" color={cyan} />,
    expandedLeading: (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ leading: 6 })]}>
        <Image systemName="water.waves" size={22} color={cyan} />
        <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>Surface</Text>
      </VStack>
    ),
    expandedTrailing: (
      <Text date={since} dateStyle="timer" modifiers={[font({ size: 24, weight: 'bold', design: 'rounded' }), monospacedDigit(), foregroundStyle(cyan), multilineTextAlignment('trailing'), frame({ maxWidth: 110 })]} />
    ),
    expandedBottom: (
      <HStack spacing={4} modifiers={[padding({ leading: 10, trailing: 10 })]}>
        <Text modifiers={[font({ size: 13 }), lineLimit(1)]}>{props.site || 'Your last dive'}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 13 }), foregroundStyle(sand)]}>Fly after</Text>
        <Text date={clear} dateStyle="time" modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(sand)]} />
      </HStack>
    ),
  };
};

export default createLiveActivity<SurfaceIntervalProps>('SurfaceInterval', SurfaceInterval);
