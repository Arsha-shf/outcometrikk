import { ShieldCheckIcon } from 'lucide-react';
import {
  LayerCard,
  LayerCardFooter,
  LayerCardHeader,
  LayerCardPanel,
  LayerCardTitle,
  StatusDot,
} from '@outcometrik/ui';

function ProofSparkline() {
  return (
    <svg
      width="96"
      height="32"
      viewBox="0 0 96 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="auth-proof-spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor="var(--accent-primary)"
            stopOpacity="0.16"
          />
          <stop
            offset="100%"
            stopColor="var(--accent-primary)"
            stopOpacity="0"
          />
        </linearGradient>
      </defs>
      <path
        d="M2 26 L24 22 L48 17 L72 13 L94 6 L94 31 L2 31 Z"
        fill="url(#auth-proof-spark-fill)"
      />
      <path
        d="M2 26 L24 22 L48 17 L72 13 L94 6"
        stroke="var(--accent-primary)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="94" cy="6" r="2.5" fill="var(--accent-primary)" />
    </svg>
  );
}

/** Institutional proof panel displayed alongside the sign-in form on wide viewports. */
export function AuthProofPane() {
  return (
    <aside
      aria-label="Platform verification summary"
      data-slot="auth-proof-pane"
      className="hidden flex-col justify-between border-l border-border bg-sidebar p-12 lg:flex"
    >
      <div>
        <StatusDot variant="success" label="Pilot active · 2026–2027 Fall" />
      </div>

      <LayerCard className="w-full max-w-[420px]">
        <LayerCardHeader>
          <LayerCardTitle className="text-xs font-medium text-muted-foreground">
            Verified cohort attainment
          </LayerCardTitle>
        </LayerCardHeader>

        <LayerCardPanel>
          <div className="flex items-end justify-between gap-4">
            <p className="tabular-mono text-[34px] leading-none font-semibold tracking-[-0.025em] text-[var(--accent-primary)]">
              81.2
            </p>
            <ProofSparkline />
          </div>
          <p className="mt-2.5 text-xs text-muted-foreground">
            Mean across 7 measured POs · n=42 of 45 students · Series v1
          </p>

          <dl className="mt-5 grid gap-2.5 border-t border-border pt-4 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Scoring precision</dt>
              <dd className="tabular-mono font-medium text-foreground">
                Decimal · ROUND_HALF_UP
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Publication ledger</dt>
              <dd className="tabular-mono font-medium text-foreground">
                Immutable snapshots
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Authorization</dt>
              <dd className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <ShieldCheckIcon
                  className="size-3.5 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span>Scoped least-privilege</span>
              </dd>
            </div>
          </dl>
        </LayerCardPanel>

        <LayerCardFooter>
          Hardware-verified outcome ledger · RBAC enforced
        </LayerCardFooter>
      </LayerCard>

      <p className="text-xs text-muted-foreground">
        Acıbadem University Computer Engineering · Decimal-precision outcome
        attainment ledger
      </p>
    </aside>
  );
}
