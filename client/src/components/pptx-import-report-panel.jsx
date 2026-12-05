import React, { useMemo } from 'react'
import {
  summarizePptxImportWarnings,
  WARNING_CATEGORY_EXPLANATIONS,
} from '../utils/pptx-import-summary'

/**
 * Editor-only bounded import diagnostics panel.
 * Does not display job IDs, capabilities, paths, or raw stderr.
 */
export default function PptxImportReportPanel({ presentation, className = '', onDismiss }) {
  const report = presentation?._pptxImportReport
  const summaryText = useMemo(
    () =>
      summarizePptxImportWarnings(presentation) ||
      summarizePptxImportWarnings({ reportSummary: report?.summary }),
    [presentation, report]
  )

  const dismissButton =
    typeof onDismiss === 'function' ? (
      <button
        type="button"
        data-testid="pptx-import-report-dismiss"
        aria-label="Dismiss import diagnostics"
        title="Dismiss"
        onClick={onDismiss}
        className="shrink-0 rounded px-1.5 py-0.5 text-sm leading-none text-text-secondary hover:bg-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
      >
        ×
      </button>
    ) : null

  if (!report && !summaryText) {
    return (
      <aside
        className={className}
        data-testid="pptx-import-report-panel"
        aria-label="PPTX import report unavailable"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm text-text-secondary">
            No import diagnostics available for this presentation.
          </p>
          {dismissButton}
        </div>
      </aside>
    )
  }

  const byType =
    report?.summary?.byType && typeof report.summary.byType === 'object'
      ? Object.entries(report.summary.byType)
      : []

  return (
    <aside
      className={className}
      data-testid="pptx-import-report-panel"
      aria-label="PPTX import diagnostics"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-semibold text-text-primary">Import diagnostics</h2>
        {dismissButton}
      </div>
      {summaryText ? (
        <p className="mt-1 text-sm text-text-secondary" data-testid="pptx-import-report-summary">
          {summaryText}
        </p>
      ) : null}
      {byType.length > 0 ? (
        <ul
          className="mt-2 list-disc pl-5 text-sm text-text-secondary"
          data-testid="pptx-import-report-types"
        >
          {byType.map(([type, count]) => {
            const explanation = WARNING_CATEGORY_EXPLANATIONS[type]
            return (
              <li key={type}>
                <span>
                  {type}: {Number(count) || 0}
                </span>
                {explanation ? (
                  <p
                    className="mt-0.5 text-xs text-text-secondary"
                    data-testid={`pptx-import-report-explanation-${type}`}
                  >
                    {explanation}
                  </p>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      {/* Never render report.jobId or raw diagnostics paths. */}
    </aside>
  )
}
