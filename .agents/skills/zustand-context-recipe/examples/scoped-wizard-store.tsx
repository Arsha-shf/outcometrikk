'use client';

import { createStoreProvider } from '@okyrychenko-dev/react-zustand-toolkit';

type WizardStore = {
  step: number;
  next: () => void;
  back: () => void;
};

export const {
  Provider: WizardProvider,
  useContextStore: useWizardStore,
  useContextStoreApi: useWizardStoreApi,
} = createStoreProvider<WizardStore>(
  (set) => ({
    step: 1,
    next: () => set((state) => ({ step: state.step + 1 })),
    back: () => set((state) => ({ step: Math.max(1, state.step - 1) })),
  }),
  'Wizard',
);

export function WizardShell({ initialStep = 1 }: { initialStep?: number }) {
  return (
    <WizardProvider onStoreInit={(store) => store.setState({ step: initialStep })}>
      <WizardControls />
    </WizardProvider>
  );
}

function WizardControls() {
  const { step, next, back } = useWizardStore((state) => ({
    step: state.step,
    next: state.next,
    back: state.back,
  }));

  return (
    <div>
      <p>Current step: {step}</p>
      <button onClick={back}>Back</button>
      <button onClick={next}>Next</button>
    </div>
  );
}
