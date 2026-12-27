import type { ComponentProps } from 'react';

/** Storybook has no Next router, so links are plain anchors. */
export default function Link(props: ComponentProps<'a'>) {
  return <a {...props} />;
}
