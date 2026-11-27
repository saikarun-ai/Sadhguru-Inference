import { Phone, ShieldAlert } from 'lucide-react';

interface CrisisCardProps {
  campusContacts: string;
  onAcknowledge: () => void;
}

const HELPLINES = [
  { name: 'Tele-MANAS', number: '14416', href: 'tel:14416' },
  { name: 'KIRAN', number: '1800-599-0019', href: 'tel:18005990019' },
  { name: 'AASRA', number: '+91-98204-66726', href: 'tel:+919820466726' },
  { name: 'Vandrevala', number: '+91-99996-66555', href: 'tel:+919999666555' },
  { name: 'iCall', number: '9152987821', href: 'tel:9152987821' },
];

export function CrisisCard({ campusContacts, onAcknowledge }: CrisisCardProps) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-300 dark:border-red-900/70 bg-red-50/80 dark:bg-red-950/30 p-5 space-y-4"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-red-900 dark:text-red-200">
            You matter. Please reach a human professional right now.
          </h3>
          <p className="text-sm text-red-800 dark:text-red-300/90 leading-relaxed">
            What you just shared sounds heavy, and I am glad you expressed it. Sadhguru is an AI companion, not a crisis or clinical service. Please connect with a trained human who can support you immediately.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        {HELPLINES.map((line) => (
          <a
            key={line.name}
            href={line.href}
            className="flex items-center justify-between px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/50 bg-white/80 dark:bg-slate-900/60 text-xs hover:border-red-400 transition-colors"
          >
            <span className="font-medium text-slate-900 dark:text-slate-100">{line.name}</span>
            <span className="font-mono-tabular text-red-700 dark:text-red-300 flex items-center gap-1.5">
              <Phone className="w-3 h-3" aria-hidden="true" />
              {line.number}
            </span>
          </a>
        ))}
      </div>

      {campusContacts.trim() && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-white/60 dark:bg-slate-900/40 p-3 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
          <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
            Campus Counseling Contacts
          </span>
          {campusContacts.trim()}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <a
          href="tel:14416"
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          Call Tele-MANAS (14416)
        </a>
        <button
          type="button"
          onClick={onAcknowledge}
          className="px-4 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/40 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          I have support / Continue conversation
        </button>
      </div>
    </div>
  );
}
