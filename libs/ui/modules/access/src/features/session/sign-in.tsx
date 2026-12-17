'use client';

import { ArrowRightIcon, EyeIcon, EyeOffIcon } from 'lucide-react';
import {
  Alert,
  AlertDescription,
  BrandCrest,
  Button,
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  Input,
  ThemeToggle,
} from '@outcometrik/ui';
import { errorMessage, type Session } from './api';
import { AuthProofPane } from './auth-proof-pane';
import { DemoPersonaSwitcher } from './demo-persona-switcher';
import { isDemoPersonasEnabled } from './personas';
import { useSignInFlow } from './use-session-hooks';

export interface SignInProps {
  onSignedIn: (session: Session) => void;
  showDemoPersonas?: boolean;
  notice?: string | null;
}

/**
 * Split-pane institutional authentication view supporting university credentials,
 * password visibility toggling, and optional local demo persona sign-in.
 */
export function SignIn({
  onSignedIn,
  showDemoPersonas = isDemoPersonasEnabled(),
  notice = null,
}: SignInProps) {
  const flow = useSignInFlow(onSignedIn);
  const usernameInvalid = Boolean(
    flow.fieldErrors.username || flow.login.isError,
  );
  const passwordInvalid = Boolean(
    flow.fieldErrors.password || flow.login.isError,
  );

  return (
    <div
      data-slot="auth-split-shell"
      className="grid min-h-svh w-full bg-background text-foreground lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]"
    >
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex min-h-svh flex-col justify-between px-6 py-6 outline-none sm:px-10 sm:py-8"
      >
        <div className="flex items-center justify-between gap-4">
          <BrandCrest subtitle="Acıbadem University · Computer Engineering" />
          <ThemeToggle variant="ghost" size="icon-sm" />
        </div>

        <div className="mx-auto my-auto w-full max-w-[380px] py-10">
          <header className="mb-6">
            <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-foreground">
              Pick up where you left off
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Sign in with your university credentials. Access is scoped to your
              assigned roles and capabilities.
            </p>
          </header>

          {notice && (
            <Alert className="mb-5">
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={flow.handleSubmit} noValidate>
            <FieldGroup className="gap-4">
              <Field data-invalid={usernameInvalid || undefined}>
                <FieldLabel htmlFor="login-username">
                  Institutional email
                </FieldLabel>
                <Input
                  ref={flow.usernameInputRef}
                  id="login-username"
                  name="username"
                  type="email"
                  autoComplete="username"
                  placeholder="name.surname@acibadem.edu.tr"
                  maxLength={150}
                  value={flow.username}
                  onChange={(e) => flow.updateUsername(e.target.value)}
                  aria-invalid={usernameInvalid || undefined}
                  aria-describedby={
                    flow.fieldErrors.username
                      ? 'login-username-error'
                      : undefined
                  }
                />
                {flow.fieldErrors.username && (
                  <FieldError id="login-username-error">
                    {flow.fieldErrors.username}
                  </FieldError>
                )}
              </Field>

              <Field data-invalid={passwordInvalid || undefined}>
                <FieldLabel htmlFor="login-password">Password</FieldLabel>
                <div className="relative">
                  <Input
                    ref={flow.passwordInputRef}
                    id="login-password"
                    name="password"
                    type={flow.showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={1024}
                    value={flow.password}
                    onChange={(e) => flow.updatePassword(e.target.value)}
                    aria-invalid={passwordInvalid || undefined}
                    aria-describedby={
                      flow.fieldErrors.password
                        ? 'login-password-error'
                        : undefined
                    }
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => flow.setShowPassword((prev) => !prev)}
                    aria-label={
                      flow.showPassword ? 'Hide password' : 'Show password'
                    }
                    aria-pressed={flow.showPassword}
                    className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-[var(--radius-input)] text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                  >
                    {flow.showPassword ? (
                      <EyeOffIcon className="size-4" aria-hidden="true" />
                    ) : (
                      <EyeIcon className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {flow.fieldErrors.password && (
                  <FieldError id="login-password-error">
                    {flow.fieldErrors.password}
                  </FieldError>
                )}
              </Field>

              {flow.login.isError && (
                <Alert variant="destructive" role="alert">
                  <AlertDescription>
                    {errorMessage(flow.login.error)}
                  </AlertDescription>
                </Alert>
              )}

              <Button
                type="submit"
                disabled={flow.login.isPending}
                className="mt-1 h-10 w-full"
              >
                <span>
                  {flow.login.isPending
                    ? 'Signing in…'
                    : 'Continue to workspace'}
                </span>
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Button>
            </FieldGroup>
          </form>

          {showDemoPersonas && (
            <DemoPersonaSwitcher
              pending={flow.login.isPending}
              activePersonaId={flow.activePersonaId}
              onSelectPersona={flow.handlePersonaSignIn}
            />
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          Need an account or access scope update? Contact your institution
          administrator.
        </p>
      </main>

      <AuthProofPane />
    </div>
  );
}
