'use client';

import { useEffect, useState } from 'react';
import { Alert, AlertDescription, AlertTitle, Button } from '@outcometrik/ui';

/** Success notice announced after a mutation completes. */
export function SavedNotice({ message }: { message: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!message) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timeout = window.setTimeout(() => setVisible(false), 4500);
    return () => window.clearTimeout(timeout);
  }, [message]);
  if (!message || !visible) return null;
  return (
    <div className="fixed top-16 right-4 z-[60] w-[min(24rem,calc(100vw-2rem))]">
      <Alert role="status" className="bg-card shadow-lg">
        <AlertTitle>Changes saved</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="mt-2"
          onClick={() => setVisible(false)}
        >
          Dismiss
        </Button>
      </Alert>
    </div>
  );
}
