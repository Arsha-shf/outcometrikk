---
name: zustand-context-recipe
description: "Use when choosing or implementing Zustand store scoping patterns in React or Next.js, including global singleton stores, provider-scoped stores, hybrid resolved hooks, reusable modules, widgets, wizards, modals, and @okyrychenko-dev/react-zustand-toolkit."
---

# Zustand Context Recipe Skill

Use this skill when the user asks about Zustand with React Context, scoped/local stores, repeated component instances, dashboard widgets, wizards, modals, reusable modules, provider lifetimes, selector re-render behavior, or `@okyrychenko-dev/react-zustand-toolkit`.

The central question is not “how do I store state?” It is: **who owns this state, how many instances of it should exist, and how should components resolve which instance to read from?**

## Source pattern

This skill is based on the architecture described in “Stop Fighting Zustand Context: Practical Store Scoping Patterns for React” and the `@okyrychenko-dev/react-zustand-toolkit` README:

- `createShallowStore`: one global singleton store with shallow-first selectors.
- `createStoreProvider`: one isolated store per mounted provider instance.
- `createStoreToolkit`: global singleton plus optional provider-scoped override, with resolved hooks that prefer scoped context and fall back to the global store.

## When to use this skill

Use this skill for:

- Multiple instances of the same component need independent Zustand state.
- A wizard, modal, dashboard panel, tab, editor, or embeddable widget needs state lifetime tied to a subtree.
- A shared component should work both standalone and inside a scoped module.
- A user is overusing one global store and sibling widgets overwrite each other.
- A user is manually wiring `createContext`, `createStore`, `useStore`, typed hooks, and `useShallow` repeatedly.
- A user asks whether Zustand Context is an anti-pattern.

Do not use this skill for:

- Simple one-off React local state where `useState` or `useReducer` is enough.
- Server cache state that belongs in TanStack Query, SWR, Remix/Next data APIs, or a framework cache.
- Form field state that belongs in a form library unless it must be shared outside the form tree.
- Apps that already work cleanly with one small global Zustand store and do not need isolated instances.

## First response strategy

When helping the user, first classify the ownership model:

1. **App-wide shared state**: every consumer should see the same state.
2. **Explicit subtree-owned state**: every provider instance should get its own store and state should disappear when that subtree unmounts.
3. **Hybrid state**: components should usually use a global store, but a subtree should be able to override the store locally.

Then recommend one of these:

| Situation | Preferred pattern | Toolkit helper |
| --- | --- | --- |
| One global store | Global singleton | `createShallowStore` |
| Independent widget/wizard/modal state | Explicit scoped provider | `createStoreProvider` |
| Component should work inside or outside scoped provider | Hybrid resolved store | `createStoreToolkit` |
| User cannot add the toolkit dependency | Vanilla Zustand + React Context | `createStore` + `createContext` + typed wrapper hooks |

Avoid vague answers like “put Zustand in Context.” Be explicit about lifetime, identity, and fallback behavior.

## Dependency check

Before implementing code in a real project, inspect or ask for the relevant parts of:

- `package.json`
- React version
- Next.js version, if applicable
- Whether the app uses the App Router and Server Components
- Existing Zustand store conventions

If the toolkit is acceptable, install:

```bash
npm install @okyrychenko-dev/react-zustand-toolkit zustand
```

Use the project’s package manager if known:

```bash
pnpm add @okyrychenko-dev/react-zustand-toolkit zustand
yarn add @okyrychenko-dev/react-zustand-toolkit zustand
bun add @okyrychenko-dev/react-zustand-toolkit zustand
```

## React and Next.js guardrails

For Next.js App Router:

- Files exporting Zustand React hooks or providers must be Client Components. Put `'use client'` at the top of those files.
- Do not call Zustand React hooks from Server Components.
- If state depends on request-specific or prop-specific data, do not initialize it as a module-level singleton unless the state is truly app-global and safe to share in the browser.
- Prefer provider-scoped stores for per-page, per-widget, per-modal, per-wizard, or per-request-like browser state.
- Keep server-fetched data as props or server cache data; initialize client-side interaction state from props via provider lifecycle hooks when needed.

For Nx monorepos:

- Put reusable store/toolkit code near the feature library that owns the state.
- Export hooks and providers through the library public API only if other libraries should consume them.
- Avoid leaking feature-private store APIs into app-level barrels.

## Recipe 1: Global singleton with shallow-first selectors

Use this when all consumers should share the same values and isolated instances are not needed.

```tsx
'use client';

import { createShallowStore } from '@okyrychenko-dev/react-zustand-toolkit';

interface SessionUser {
  id: string;
  name: string;
  role: string;
}

interface SessionStore {
  token: string | null;
  user: SessionUser | null;
  login: (token: string, user: SessionUser) => void;
  logout: () => void;
}

export const {
  useStore: useSessionStore,
  useStorePlain: useSessionStorePlain,
  useStoreApi: sessionStoreApi,
} = createShallowStore<SessionStore>((set) => ({
  token: null,
  user: null,
  login: (token, user) => set({ token, user }),
  logout: () => set({ token: null, user: null }),
}));

export function ProfileSummary() {
  const { user, logout } = useSessionStore((state) => ({
    user: state.user,
    logout: state.logout,
  }));

  if (!user) return null;

  return <button onClick={logout}>Sign out {user.name}</button>;
}
```

Use `useStorePlain` when strict equality is desired. Shallow-first selectors make object and array picks ergonomic, but they do not replace good selector design or solve deep equality problems.

## Recipe 2: Explicit provider-scoped store

Use this when every mounted subtree should own a separate store. Good for wizards, modals, editors, embeddable widgets, repeated dashboard panels, tests, and request-like isolation.

```tsx
'use client';

import { createStoreProvider } from '@okyrychenko-dev/react-zustand-toolkit';

type WizardStore = {
  step: number;
  direction: 'forward' | 'backward';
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
    direction: 'forward',
    next: () =>
      set((state) => ({
        step: state.step + 1,
        direction: 'forward',
      })),
    back: () =>
      set((state) => ({
        step: Math.max(1, state.step - 1),
        direction: 'backward',
      })),
  }),
  'Wizard',
);

export function WizardShell({ initialStep }: { initialStep: number }) {
  return (
    <WizardProvider
      onStoreInit={(store) => {
        store.setState({ step: initialStep });
      }}
      onStoreReady={(store) => {
        console.debug('Wizard mounted at step', store.getState().step);
      }}
    >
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
```

Use lifecycle hooks correctly:

- `onStoreInit`: synchronous setup before children read the store.
- `onStoreReady`: post-commit side effects such as analytics, logging, subscriptions, or imperative integration.

Do not put side effects in `onStoreInit`. Do not rely on a provider-scoped store outside its provider unless using an optional context API deliberately.

## Recipe 3: Hybrid global plus optional scoped override

Use this when reusable components should not care whether they are running against the app-wide store or a local override.

```tsx
'use client';

import { createStoreToolkit } from '@okyrychenko-dev/react-zustand-toolkit';

type ThemeStore = {
  mode: 'light' | 'dark';
  setMode: (mode: 'light' | 'dark') => void;
};

const themeToolkit = createStoreToolkit<ThemeStore>(
  (set) => ({
    mode: 'light',
    setMode: (mode) => set({ mode }),
  }),
  { name: 'Theme' },
);

export const {
  useStore: useGlobalThemeStore,
  useResolvedValue: useTheme,
  useResolvedStoreApi: useThemeStoreApi,
} = themeToolkit;

export const { Provider: ThemeProvider } = themeToolkit.provider;

export function ThemedCard() {
  const mode = useTheme((state) => state.mode);
  return <div data-theme={mode}>Card uses {mode} mode</div>;
}

export function Example() {
  return (
    <>
      <ThemedCard />

      <ThemeProvider onStoreInit={(store) => store.getState().setMode('dark')}>
        <ThemedCard />
      </ThemeProvider>
    </>
  );
}
```

Resolved hooks are convenient but can make debugging ambiguous. Use them only when the fallback behavior is intentional and easy to explain:

- Inside the matching provider: use the scoped store.
- Outside the provider: fall back to the global store.

Avoid resolved hooks when the component API should make global versus local state explicit.

## Recipe 4: Vanilla Zustand Context fallback

Use this when the user does not want the toolkit dependency or needs full control. This is more boilerplate and easier to get wrong.

```tsx
'use client';

import { createContext, useContext, useRef, type ReactNode } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { useStore } from 'zustand';

type CounterStore = {
  count: number;
  increment: () => void;
};

function createCounterStore(initialCount = 0) {
  return createStore<CounterStore>((set) => ({
    count: initialCount,
    increment: () => set((state) => ({ count: state.count + 1 })),
  }));
}

type CounterStoreApi = ReturnType<typeof createCounterStore>;

const CounterStoreContext = createContext<CounterStoreApi | null>(null);

export function CounterProvider({
  children,
  initialCount = 0,
}: {
  children: ReactNode;
  initialCount?: number;
}) {
  const storeRef = useRef<CounterStoreApi | null>(null);

  if (!storeRef.current) {
    storeRef.current = createCounterStore(initialCount);
  }

  return (
    <CounterStoreContext.Provider value={storeRef.current}>
      {children}
    </CounterStoreContext.Provider>
  );
}

export function useCounterStore<T>(selector: (state: CounterStore) => T): T {
  const store = useContext(CounterStoreContext);

  if (!store) {
    throw new Error('useCounterStore must be used within CounterProvider');
  }

  return useStore(store, selector);
}
```

Key rules for vanilla context:

- Create the store exactly once per provider instance, usually with `useRef` or lazy `useState`.
- Store the vanilla store API in context, not selected state values.
- Consume with `useStore(store, selector)`.
- Throw a clear error when the hook is used outside the provider.
- Add shallow comparison manually when selectors return objects or arrays.

## Middleware guidance

Zustand middleware belongs in the store creator:

```tsx
import { createShallowStore } from '@okyrychenko-dev/react-zustand-toolkit';
import { devtools, persist } from 'zustand/middleware';

type CartStore = {
  items: string[];
  addItem: (item: string) => void;
};

export const { useStore: useCartStore, useStoreApi: cartStoreApi } =
  createShallowStore<CartStore, [['zustand/persist', CartStore], ['zustand/devtools', never]]>(
    persist(
      devtools(
        (set) => ({
          items: [],
          addItem: (item) => set((state) => ({ items: [...state.items, item] })),
        }),
        { name: 'CartStore' },
      ),
      { name: 'cart-storage' },
    ),
  );
```

Do not claim the toolkit automatically wires dynamic provider instances into Redux DevTools. If DevTools are needed, apply `devtools(...)` in the store creator and verify behavior in the app.

## Selector and performance rules

- Select only what the component needs.
- Prefer stable actions defined inside the store creator.
- Avoid returning large freshly-created objects from selectors.
- Shallow-first helpers reduce repeated `useShallow` boilerplate for object/array picks.
- Shallow comparison does not solve deep nested mutation problems.
- Keep derived data either in memoized selectors or explicit store state when it is expensive and reused.
- Avoid storing non-serializable browser objects unless the lifecycle is strictly local and understood.

## Testing recipes

For provider-scoped stores, test isolation explicitly:

```tsx
render(
  <>
    <WizardProvider>
      <WizardControls data-testid="a" />
    </WizardProvider>
    <WizardProvider>
      <WizardControls data-testid="b" />
    </WizardProvider>
  </>,
);
```

Assertions should prove that interacting with one provider subtree does not mutate the other.

For resolved hooks, test both modes:

1. Component outside provider reads the global store.
2. Component inside provider reads the scoped store.
3. Updating scoped state does not unexpectedly mutate global state.

## Review checklist

Before finalizing an answer or patch, verify:

- The chosen pattern matches the desired state ownership model.
- Provider files that export hooks/components have `'use client'` in Next.js App Router projects.
- Store initialization from props happens once per provider instance.
- No module-level singleton is used for data that should be isolated per widget/page/request-like subtree.
- Hook names communicate whether they are global, context-only, or resolved.
- Errors for missing providers are clear.
- Selectors are narrow and avoid unnecessary re-renders.
- Middleware is applied in the store creator, not bolted onto consumers.
- Tests cover multiple provider instances when isolation is the main reason for the design.

## Suggested naming convention

Use names that reveal ownership:

- Global singleton: `useSessionStore`, `sessionStoreApi`
- Context-only scoped hook: `useWizardStore`, `WizardProvider`
- Hybrid resolved hook: `useTheme`, `ThemeProvider`, `useGlobalThemeStore`
- Avoid ambiguous names like `useStore` outside tiny examples.

## Common diagnoses

### “My dashboard widgets overwrite each other.”

Diagnosis: the widget uses a module-level global store. Use `createStoreProvider` so each widget provider owns an instance.

### “I want the same component to work in a standalone demo and inside the app shell.”

Diagnosis: use `createStoreToolkit` and resolved hooks if fallback-to-global is intentional.

### “I just want fewer re-renders when selecting `{ a, b }`.”

Diagnosis: use `createShallowStore` or manual `useShallow`; do not introduce scoped providers solely for selector ergonomics.

### “My Next.js Server Component crashes when importing the hook.”

Diagnosis: the hook is client-only. Move the consumer to a Client Component or pass server data into a client provider as props.

### “The initial prop changed but my Zustand state did not update.”

Diagnosis: provider store creation runs once. Decide whether prop changes should reset the store, patch state in an effect, or remount the provider with a `key`.

## Answer style

When responding to users:

- Start with the ownership diagnosis.
- Recommend exactly one primary pattern unless tradeoffs are central to the question.
- Provide a complete TypeScript example with exported provider and hooks.
- Mention when a file needs `'use client'`.
- Include migration notes if replacing a global store.
- Include tests or an isolation assertion for scoped-provider bugs.
- Be honest about ambiguity in resolved hooks.
