import React from 'react';
import { Barcode, FileSpreadsheet, ShieldCheck, ArrowLeftRight } from 'lucide-react';

interface SignedOutScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutScreen: React.FC<SignedOutScreenProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  return (
    <div className="min-h-screen bg-[#F6F7F8] text-[#0F172A] flex flex-col">
      {/* Executive Espresso Header */}
      <header className="h-16 border-b border-[#2A211A] bg-[#14100D] px-6 lg:px-10 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" />
          <span>
            Elias - Stock<span className="text-[#F97316]">Audit</span>
          </span>
        </span>
        <span className="text-xs font-medium text-[#C7C2BD] whitespace-nowrap shrink-0 hidden sm:inline">
          Google Drive &amp; Google Sheets Integration
        </span>
      </header>

      {/* Main split content */}
      <main className="flex-1 flex items-center justify-center px-6 py-12 lg:py-16">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          {/* Left column: primary connect focal anchor */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#EA580C] uppercase tracking-wider mb-3">
              Inventory Reconciliation Workspace
            </p>
            <h1
              className="font-display font-bold tracking-tight text-[#0F172A] leading-[1.08]"
              style={{ fontSize: 'clamp(2.1rem, 4vw, 3.25rem)' }}
            >
              Audit your Google Sheet inventory without breaking formulas.
            </h1>
            <p className="mt-5 text-[15px] text-[#475569] leading-relaxed max-w-xl">
              Sign in with Google to browse your Drive spreadsheets, count stock
              by Store, Display, Display Shelf, and Reject using a barcode
              scanner or manual entry, track Short &amp; Over discrepancies in
              real time, and sync verified counts back to your sheet.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isSigningIn ? 'Connecting...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>
              <span className="text-xs text-[#64748B]">
                Accesses only Google Drive spreadsheets &amp; Sheets you open.
              </span>
            </div>

            {notice && (
              <div
                role="alert"
                className="mt-5 px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700 max-w-xl break-words leading-relaxed"
              >
                {notice}
              </div>
            )}
          </div>

          {/* Right column: crisp white summary card */}
          <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-7 flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#0F172A] pb-4 border-b border-[#E5E7EB]">
                What connecting unlocks
              </h2>
              <ul className="divide-y divide-[#F1F5F9]">
                <li className="py-4 flex items-start gap-3.5">
                  <div className="p-2 rounded-lg bg-[#FFF7ED] text-[#EA580C] shrink-0">
                    <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Browse Google Drive Sheets
                    </p>
                    <p className="mt-0.5 text-[13px] text-[#64748B] leading-snug">
                      Search and select any inventory workbook and sheet tab, or
                      paste a spreadsheet link directly.
                    </p>
                  </div>
                </li>
                <li className="py-4 flex items-start gap-3.5">
                  <div className="p-2 rounded-lg bg-[#FFF7ED] text-[#EA580C] shrink-0">
                    <Barcode className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Barcode Scan &amp; Manual Entry
                    </p>
                    <p className="mt-0.5 text-[13px] text-[#64748B] leading-snug">
                      Auto +1 continuous scan, counting popup, or manual qty
                      entry across Store Stock, Display, Shelf, and Reject.
                    </p>
                  </div>
                </li>
                <li className="py-4 flex items-start gap-3.5">
                  <div className="p-2 rounded-lg bg-[#FFF7ED] text-[#EA580C] shrink-0">
                    <ArrowLeftRight className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Live Short &amp; Over Reconciliation
                    </p>
                    <p className="mt-0.5 text-[13px] text-[#64748B] leading-snug">
                      Compare physical counts against Quantity On Hand with unit
                      and value variance breakdowns.
                    </p>
                  </div>
                </li>
                <li className="py-4 flex items-start gap-3.5">
                  <div className="p-2 rounded-lg bg-[#FFF7ED] text-[#EA580C] shrink-0">
                    <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Formula-Safe Auto-Sync
                    </p>
                    <p className="mt-0.5 text-[13px] text-[#64748B] leading-snug">
                      Formula columns are automatically detected and skipped.
                      Toggle live Auto-Sync on or off anytime.
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            <p className="pt-4 border-t border-[#E5E7EB] text-xs text-[#64748B]">
              No inventory data is stored on any external server. Your login and
              connected sheet stay saved on this device until you sign out.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
