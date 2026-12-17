# Core UI

Shared, tree-shakable React component system based on Radix UI, shadcn/ui conventions, and compound component architecture. Import supported primitives from `@outcometrik/ui`.

- `src/primitives/`: headless polymorphic `Slot`, `RovingFocusGroup`, and `VisuallyHidden` primitives
- `src/components/`: styled compound components (`button/`, `dialog/`, `data-table/`, `app-shell/`, `combobox/`, `query-state`, `alert`, `empty`, `field`, `table`, `chart`, etc.)
- `src/hooks/`: `useControllableState`, `useMediaQuery`, `useIsMobile`, `useEscapeKey`, `useDebounce`
- `src/styles/`: canonical OKLCH semantic design tokens (`tokens.css`) and reduced-motion-safe keyframes (`animations.css`)
- `src/utils/`: `cn`, `composeRefs`, `composeEventHandlers`, `mergeProps`

No domain modules are imported here.

Run the shadcn CLI from `apps/web`; the configured aliases point at this package. Review generated files, keep internal imports relative, add explicit public exports in `src/index.ts`, and declare package dependencies here. `apps/web/app/globals.css` imports `@outcometrik/ui` token stylesheets and registers Tailwind `@source` paths.

The `ui-core` Nx project provides `lint`, `test`, `typecheck`, `storybook`, and `build-storybook` targets.
