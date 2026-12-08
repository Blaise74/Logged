import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, frame, lineLimit, monospacedDigit, padding, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

/** What the app hands the widget. Times are milliseconds since 1970 so they survive the trip as JSON. */
export type DiveStatusProps = {
  dives: number;
  hours: number;
  lastSite: string;
  lastAt: number;
  noFlyUntil: number;
};

const DiveStatus = (props: DiveStatusProps, env: WidgetEnvironment) => {
  'widget';
  const sand = '#f4c86a';
  const cyan = '#4fd6e0';
  const text = '#e8f4f8';
  const muted = '#8fb3c4';
  const now = env.date ? env.date.getTime() : Date.now();
  const grounded = props.noFlyUntil > now;
  const bg = { type: 'linearGradient' as const, colors: ['#0b3550', '#061826'], startPoint: { x: 0, y: 0 }, endPoint: { x: 0.6, y: 1 } };
  const family = env.widgetFamily;

  if (family === 'accessoryInline') {
    return grounded
      ? <Text date={new Date(props.noFlyUntil)} dateStyle="timer" />
      : <Text>{`${props.dives} dives logged`}</Text>;
  }

  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[containerBackground({ type: 'hierarchical', style: 'quaternary' }, 'widget'), widgetURL('logged://')]}>
        <Text modifiers={[font({ size: 12, weight: 'semibold' })]}>{grounded ? 'No flying for' : 'Logged'}</Text>
        {grounded
          ? <Text date={new Date(props.noFlyUntil)} dateStyle="timer" modifiers={[font({ size: 20, weight: 'bold' }), monospacedDigit()]} />
          : <Text modifiers={[font({ size: 20, weight: 'bold' })]}>{`${props.dives} dives`}</Text>}
        <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>{grounded ? 'Clear to fly soon' : `${props.hours} h underwater`}</Text>
      </VStack>
    );
  }

  const status = grounded ? (
    <VStack alignment="leading" spacing={2}>
      <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(sand)]}>NO FLYING</Text>
      <Text date={new Date(props.noFlyUntil)} dateStyle="timer" modifiers={[font({ size: 28, weight: 'heavy', design: 'rounded' }), monospacedDigit(), foregroundStyle(text), lineLimit(1)]} />
      <HStack spacing={3}>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>Clear at</Text>
        <Text date={new Date(props.noFlyUntil)} dateStyle="time" modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(muted)]} />
      </HStack>
    </VStack>
  ) : (
    <VStack alignment="leading" spacing={2}>
      <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(cyan)]}>LOGGED</Text>
      <Text modifiers={[font({ size: 30, weight: 'heavy', design: 'rounded' }), foregroundStyle(text)]}>{`${props.dives}`}</Text>
      <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>{props.dives === 1 ? 'dive' : 'dives'}</Text>
    </VStack>
  );

  const last = props.lastAt > 0 ? (
    <VStack alignment="leading" spacing={2}>
      <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(cyan)]}>LAST DIVE</Text>
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(text), lineLimit(2)]}>{props.lastSite || 'Unnamed site'}</Text>
      <HStack spacing={3}>
        <Text date={new Date(props.lastAt)} dateStyle="relative" modifiers={[font({ size: 12 }), foregroundStyle(muted), lineLimit(1)]} />
        <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>ago</Text>
      </HStack>
    </VStack>
  ) : (
    <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>Import a dive to get started</Text>
  );

  if (family === 'systemMedium') {
    return (
      <HStack alignment="top" spacing={16} modifiers={[containerBackground(bg, 'widget'), widgetURL('logged://')]}>
        <VStack alignment="leading" spacing={8}>
          {status}
          <Spacer />
          <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>{`${props.hours} h underwater`}</Text>
        </VStack>
        <Spacer />
        <VStack alignment="leading" modifiers={[frame({ maxWidth: 150, alignment: 'leading' })]}>
          {last}
          <Spacer />
        </VStack>
      </HStack>
    );
  }

  return (
    <VStack alignment="leading" spacing={6} modifiers={[containerBackground(bg, 'widget'), widgetURL('logged://'), frame({ maxWidth: 400, maxHeight: 400, alignment: 'topLeading' })]}>
      {status}
      <Spacer />
      <Text modifiers={[font({ size: 12 }), foregroundStyle(muted), lineLimit(1)]}>
        {props.lastAt > 0 ? (props.lastSite || 'Last dive') : `${props.hours} h underwater`}
      </Text>
    </VStack>
  );
};

export default createWidget<DiveStatusProps>('DiveStatus', DiveStatus, { dives: 0, hours: 0, lastSite: '', lastAt: 0, noFlyUntil: 0 });
