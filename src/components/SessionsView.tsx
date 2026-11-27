import { Download, RotateCcw, Trash2 } from 'lucide-react';
import type { InferenceTelemetryLog, IntensitySession, WorkflowProfileId } from '../types/inference';
import { SparklineChart } from './SparklineChart';

interface SessionsViewProps {
  sessions: IntensitySession[];
  onClearSessions: () => void;
  telemetryLogs: InferenceTelemetryLog[];
  onClearTelemetry: () => void;
  activeProfile: WorkflowProfileId;
  knowledgeBase: string;
  onUpdateKnowledgeBase: (kb: string) => void;
  onResetKnowledgeBase: () => void;
  campusContacts: string;
  onUpdateCampusContacts: (contacts: string) => void;
  onNotify: (msg: string) => void;
}

export function SessionsView({
  sessions,
  onClearSessions,
  telemetryLogs,
  onClearTelemetry,
  activeProfile,
  knowledgeBase,
  onUpdateKnowledgeBase,
  onResetKnowledgeBase,
  campusContacts,
  onUpdateCampusContacts,
  onNotify,
}: SessionsViewProps) {
  function handleExportSessions() {
    if (sessions.length === 0) {
      onNotify('No sessions to export.');
      return;
    }
    const blob = new Blob([JSON.stringify(sessions, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sadhguru-sessions-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('Session log exported.');
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Sessions, Telemetry & Knowledge Map
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Inspect measurable before/after intervention outcomes, provider latency logs, and customize your Sadhguru routing table or campus contacts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Intensity Sparkline */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Intensity Shift Log
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Before/after emotional intensity ratings stored locally
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportSessions}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={onClearSessions}
                className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear
              </button>
            </div>
          </div>

          <SparklineChart sessions={sessions} />

          {sessions.length > 0 && (
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
              {[...sessions].reverse().slice(0, 10).map((s) => (
                <div key={s.id} className="py-2 flex items-center justify-between gap-4 text-xs">
                  <span className="text-slate-600 dark:text-slate-300 truncate">{s.trigger || s.profile}</span>
                  <span className="font-mono-tabular whitespace-nowrap shrink-0 text-slate-500">
                    {s.before} → {s.after}{' '}
                    <strong className={s.delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                      ({s.delta > 0 ? `-${s.delta}` : s.delta === 0 ? '0' : `+${Math.abs(s.delta)}`})
                    </strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Provider Execution Log */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Inference Execution Log
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real provider latencies, routing targets, and token usage
              </p>
            </div>
            <button
              type="button"
              onClick={onClearTelemetry}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Clear Log
            </button>
          </div>

          {telemetryLogs.length === 0 ? (
            <div className="py-6 text-sm text-slate-500 dark:text-slate-400">
              No inference runs recorded in this session yet. Send a message in the Playground to log real provider telemetry.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Provider</th>
                    <th className="py-2 pr-3 font-medium">Model</th>
                    <th className="py-2 pr-3 font-medium text-right">Latency</th>
                    <th className="py-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono-tabular">
                  {telemetryLogs.slice(0, 20).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-2 pr-3 text-slate-900 dark:text-slate-100">
                        {log.providerId}
                        {log.routedVia ? <span className="text-slate-400"> ({log.routedVia})</span> : null}
                      </td>
                      <td className="py-2 pr-3 text-slate-600 dark:text-slate-300 max-w-44 truncate">{log.model}</td>
                      <td className="py-2 pr-3 text-right text-slate-700 dark:text-slate-300">{log.latencyMs}ms</td>
                      <td className={`py-2 text-right font-medium ${log.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {log.ok ? 'OK' : 'Failed'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Knowledge Base & Campus Contacts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Routing Table / Knowledge Base ({activeProfile})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Injected into Sadhguru&apos;s inference system prompt
              </p>
            </div>
            <button
              type="button"
              onClick={onResetKnowledgeBase}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Default
            </button>
          </div>
          <textarea
            value={knowledgeBase}
            onChange={(e) => onUpdateKnowledgeBase(e.target.value)}
            rows={10}
            className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Campus Counseling Contacts
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Displayed alongside national helplines if SatyaSandha crisis escalation triggers
            </p>
          </div>
          <textarea
            value={campusContacts}
            onChange={(e) => onUpdateCampusContacts(e.target.value)}
            rows={10}
            placeholder={`Campus Counselor: +91-XXXXX-XXXXX (Mon-Fri 9:00-17:00)\nStudent Wellness Center: wellness@university.edu`}
            className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>
    </div>
  );
}
