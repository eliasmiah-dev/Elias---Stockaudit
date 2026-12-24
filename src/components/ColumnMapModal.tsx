import React, { useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { ColumnMap, FormulaProtectionMap } from '../types/inventory';
import { colIndexToLetter } from '../lib/googleWorkspace';

interface ColumnMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  headers: string[];
  columnMap: ColumnMap;
  formulaProtection: FormulaProtectionMap;
  onApply: (nextMap: ColumnMap, nextProtection: FormulaProtectionMap) => void;
}

const FIELD_DEFS: Array<{
  key: keyof Omit<ColumnMap, 'headerRowIndex'>;
  label: string;
  protectKey?: keyof FormulaProtectionMap;
}> = [
  { key: 'slNo', label: 'Sl No' },
  { key: 'barcode', label: 'Barcode / SKU' },
  { key: 'displayName', label: 'Display Name' },
  { key: 'salesPrice', label: 'Sales Price' },
  { key: 'quantityOnHand', label: 'Quantity On Hand' },
  { key: 'storeStock', label: 'Store Stock', protectKey: 'storeStock' },
  { key: 'display', label: 'Display', protectKey: 'display' },
  { key: 'displayShelf', label: 'Display Shelf', protectKey: 'displayShelf' },
  { key: 'reject', label: 'Reject', protectKey: 'reject' },
  {
    key: 'physicalStock',
    label: 'Physical Stock',
    protectKey: 'physicalStock',
  },
  {
    key: 'physicalFormula',
    label: 'Physical Stock (Formula)',
    protectKey: 'physicalFormula',
  },
  { key: 'shortOver', label: 'Short & Over', protectKey: 'shortOver' },
  { key: 'status', label: 'Status', protectKey: 'status' },
];

export const ColumnMapModal: React.FC<ColumnMapModalProps> = ({
  isOpen,
  onClose,
  headers,
  columnMap,
  formulaProtection,
  onApply,
}) => {
  const [draftMap, setDraftMap] = useState<ColumnMap>(columnMap);
  const [draftProtection, setDraftProtection] =
    useState<FormulaProtectionMap>(formulaProtection);

  if (!isOpen) return null;

  const updateCol = (
    key: keyof Omit<ColumnMap, 'headerRowIndex'>,
    rawVal: string
  ) => {
    const val = rawVal === '' ? null : Number(rawVal);
    setDraftMap((prev) => ({ ...prev, [key]: val }));
  };

  const toggleProtect = (key: keyof FormulaProtectionMap) => {
    setDraftProtection((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Column mapping and formula protection"
    >
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xl w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Column Mapping &amp; Formula Protection
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Header row detected at Sheet Row{' '}
              <span className="font-mono tabular-nums font-semibold text-[#EA580C]">
                {draftMap.headerRowIndex + 1}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-2">
          <div className="grid grid-cols-12 text-[11px] font-semibold uppercase tracking-wide text-[#64748B] pb-2 border-b border-[#E5E7EB]">
            <span className="col-span-5">Audit Field</span>
            <span className="col-span-5">Sheet Column</span>
            <span className="col-span-2 text-right">Protect</span>
          </div>

          {FIELD_DEFS.map((field) => {
            const currentIdx = draftMap[field.key];
            return (
              <div
                key={field.key}
                className="grid grid-cols-12 items-center gap-2 py-1"
              >
                <span className="col-span-5 text-sm text-[#1E293B] truncate">
                  {field.label}
                </span>
                <div className="col-span-5">
                  <select
                    value={currentIdx === null ? '' : String(currentIdx)}
                    onChange={(e) => updateCol(field.key, e.target.value)}
                    className="w-full h-8 px-2 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] focus:outline-none focus:border-[#EA580C]"
                  >
                    <option value="">Not mapped</option>
                    {headers.map((h, i) => (
                      <option key={i} value={i}>
                        {colIndexToLetter(i)}: {h.trim() || '(Blank)'}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 flex justify-end">
                  {field.protectKey ? (
                    <button
                      type="button"
                      onClick={() => toggleProtect(field.protectKey!)}
                      title="Skip this column when syncing back to Google Sheets"
                      className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-md border transition-colors ${
                        draftProtection[field.protectKey]
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-[#D1D5DB] bg-white text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      {draftProtection[field.protectKey] ? 'On' : 'Off'}
                    </button>
                  ) : (
                    <span className="text-xs text-[#CBD5E1]">—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-[#E5E7EB] bg-[#F8FAFC] flex items-center justify-between gap-3">
          <p className="text-xs text-[#64748B]">
            Protected columns are never overwritten during sync.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draftMap, draftProtection);
                onClose();
              }}
              className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C]"
            >
              Apply Mapping
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
