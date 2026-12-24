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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Column mapping and formula protection"
    >
      <div className="bg-[#111114] border border-[#27272A] rounded-lg w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#27272A] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
              Column Mapping &amp; Formula Protection
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Header row detected at Sheet Row{' '}
              <span className="font-mono tabular-nums text-[#FB923C]">
                {draftMap.headerRowIndex + 1}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#27272A]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-2.5">
          <div className="grid grid-cols-12 text-xs font-medium text-[#A1A1AA] pb-2 border-b border-[#27272A]">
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
                <span className="col-span-5 text-sm text-[#E4E4E7] truncate">
                  {field.label}
                </span>
                <div className="col-span-5">
                  <select
                    value={currentIdx === null ? '' : String(currentIdx)}
                    onChange={(e) => updateCol(field.key, e.target.value)}
                    className="w-full h-8 px-2 text-xs border border-[#3F3F46] rounded-md bg-[#0D0D10] text-[#FAFAFA] focus:outline-none focus:border-[#F97316]"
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
                      className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded border transition-colors ${
                        draftProtection[field.protectKey]
                          ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-400'
                          : 'border-[#3F3F46] text-[#A1A1AA] hover:text-[#FAFAFA]'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      {draftProtection[field.protectKey] ? 'On' : 'Off'}
                    </button>
                  ) : (
                    <span className="text-xs text-[#52525B]">—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-[#27272A] bg-[#18181B] flex items-center justify-between gap-3">
          <p className="text-xs text-[#A1A1AA]">
            Protected columns are never overwritten during sync.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 text-xs font-medium border border-[#3F3F46] bg-[#111114] rounded-md text-[#D4D4D8] hover:text-[#FAFAFA]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draftMap, draftProtection);
                onClose();
              }}
              className="h-9 px-4 text-xs font-semibold bg-[#F97316] text-[#09090B] rounded-md hover:bg-[#FB923C]"
            >
              Apply Mapping
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
