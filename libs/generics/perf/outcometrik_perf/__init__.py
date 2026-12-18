"""Reusable performance measurement and regression tooling for Outcometrik."""

from outcometrik_perf.experiments import (
    ExperimentValidationResult,
    find_default_schema_path,
    load_experiment_file,
    load_experiment_schema,
    validate_experiment_data,
    validate_experiment_file,
)
from outcometrik_perf.postgres import (
    PlanSummary,
    StatementStat,
    TableStorageStat,
    collect_pg_settings,
    collect_pg_stat_statements,
    collect_table_stats,
    explain_json,
    parse_explain_json,
    pg_cache_hit_ratio,
    reset_pg_stat_statements,
)
from outcometrik_perf.regression import (
    ComparisonEntry,
    RegressionReport,
    TargetVerdict,
    compare_runs,
    evaluate_targets,
    load_targets,
    verdict,
)
from outcometrik_perf.report import render_markdown
from outcometrik_perf.stats import (
    MIN_SAMPLES_FOR_P95,
    SEED_VERSION,
    fmt_bytes,
    percentile,
    summarize,
)

__all__ = [
    "MIN_SAMPLES_FOR_P95",
    "SEED_VERSION",
    "ComparisonEntry",
    "ExperimentValidationResult",
    "PlanSummary",
    "RegressionReport",
    "StatementStat",
    "TableStorageStat",
    "TargetVerdict",
    "collect_pg_settings",
    "collect_pg_stat_statements",
    "collect_table_stats",
    "compare_runs",
    "evaluate_targets",
    "explain_json",
    "find_default_schema_path",
    "fmt_bytes",
    "load_experiment_file",
    "load_experiment_schema",
    "load_targets",
    "parse_explain_json",
    "percentile",
    "pg_cache_hit_ratio",
    "render_markdown",
    "reset_pg_stat_statements",
    "summarize",
    "validate_experiment_data",
    "validate_experiment_file",
    "verdict",
]
