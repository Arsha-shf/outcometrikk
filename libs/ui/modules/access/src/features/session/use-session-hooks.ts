'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSession, signIn, type Session } from './api';
import {
  getDemoPersonaPassword,
  validateSignInFields,
  type DemoPersona,
  type SignInValidationErrors,
} from './personas';

/** Queries the authenticated user's session, role assignments, and scopes. */
export function useSession() {
  return useQuery({
    queryKey: ['session'],
    queryFn: ({ signal }) => getSession(signal),
    staleTime: 0,
  });
}

/**
 * Encapsulates sign-in form fields, password visibility, demo persona login,
 * client-side validation, and session cache reset.
 */
export function useSignInFlow(onSignedIn: (session: Session) => void) {
  const client = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SignInValidationErrors>({});
  const [activePersonaId, setActivePersonaId] = useState<string | null>(null);

  const usernameInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const login = useMutation({
    mutationFn: (credentials: { username: string; password: string }) =>
      signIn(credentials.username, credentials.password),
    onSuccess: async (session) => {
      setPassword('');
      setActivePersonaId(null);
      await client.cancelQueries();
      client.clear();
      client.setQueryData(['session'], session);
      onSignedIn(session);
    },
    onError: () => {
      setActivePersonaId(null);
    },
  });

  function updateUsername(next: string) {
    setUsername(next);
    if (fieldErrors.username) {
      setFieldErrors((prev) => ({ ...prev, username: undefined }));
    }
  }

  function updatePassword(next: string) {
    setPassword(next);
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({ ...prev, password: undefined }));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateSignInFields(username, password);
    setFieldErrors(errors);

    if (errors.username) {
      usernameInputRef.current?.focus();
      return;
    }
    if (errors.password) {
      passwordInputRef.current?.focus();
      return;
    }

    login.mutate({ username: username.trim(), password });
  }

  function handlePersonaSignIn(persona: DemoPersona) {
    setFieldErrors({});
    setUsername(persona.username);
    const demoPassword = getDemoPersonaPassword(password);
    if (!demoPassword) {
      setActivePersonaId(null);
      setFieldErrors({
        password: `Enter your local seed_demo password (or set NEXT_PUBLIC_DEMO_SEED_PASSWORD) to sign in as ${persona.name}.`,
      });
      passwordInputRef.current?.focus();
      return;
    }
    setActivePersonaId(persona.id);
    login.mutate({ username: persona.username, password: demoPassword });
  }

  return {
    username,
    password,
    showPassword,
    setShowPassword,
    fieldErrors,
    activePersonaId,
    usernameInputRef,
    passwordInputRef,
    login,
    updateUsername,
    updatePassword,
    handleSubmit,
    handlePersonaSignIn,
  };
}
