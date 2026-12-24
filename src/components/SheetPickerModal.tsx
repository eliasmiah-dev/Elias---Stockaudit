import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Search,
  FileSpreadsheet,
  RefreshCw,
  Upload,
  ArrowRight,
  Link2,
  AlertCircle,
  Loader2,
  ChevronLeft,
} from 'lucide-react';
import { DriveSpreadsheet, SheetTab } from '../types/inventory';
import {
  extractSpreadsheetId,
  getSpreadsheetMetadata,
  listDriveSpreadsheets,
  WorkspaceApiError,
} from '../lib/googleWorkspace';

interface SheetPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  accessToken: string;
  onAuthError: () => void;
  onSelectGoogleSheet: (
    spreadsheetId: string,
    spreadsheetName: string,
    sheetTitle: string,
    webViewLink?: string
  ) => Promise<void>;
  onUploadCsv: (fileName: string, text: string) => void;
  canClose: boolean;
}

export const SheetPickerModal: React.FC<SheetPickerModalProps> = ({
  isOpen,
  onClose,
  accessToken,
  onAuthError,
  onSelectGoogleSheet,
  onUploadCsv,
  canClose,
}) => {
  const [files, setFiles] = useState<DriveSpreadsheet[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [urlInput, setUrlInput] = useState('');
  const [selectedSpreadsheet, setSelectedSpreadsheet] = useState<{
    id: string;
    title: string;
    webViewLink?: string;
    tabs: SheetTab[];
  } | null>(null);
  const [isLoadingTabs, setIsLoadingTabs] = useState(false);
  const [loadingTabTitle, setLoadingTabTitle] = useState<string | null>(null);
  const [isLoadingAttachment, setIsLoadingAttachment] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFiles = async (query = '') => {
    setIsLoadingFiles(true);
    setError(null);
    try {
      const results = await listDriveSpreadsheets(accessToken, query);
      setFiles(results);
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthError();
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load Google Drive spreadsheets.'
      );
    } finally {
      setIsLoadingFiles(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setSelectedSpreadsheet(null);
      setError(null);
      loadFiles(searchQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadFiles(searchQuery);
  };

  const openSpreadsheet = async (spreadsheetId: string) => {
    setIsLoadingTabs(true);
    setError(null);
    try {
      const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
      if (meta.tabs.length === 1) {
        setLoadingTabTitle(meta.tabs[0].title);
        await onSelectGoogleSheet(
          meta.id,
          meta.title,
          meta.tabs[0].title,
          meta.webViewLink
        );
        setLoadingTabTitle(null);
        onClose();
        return;
      }
      setSelectedSpreadsheet(meta);
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthError();
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Could not read spreadsheet details. Verify access and ID.'
      );
    } finally {
      setIsLoadingTabs(false);
      setLoadingTabTitle(null);
    }
  };

  const handleUrlOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractSpreadsheetId(urlInput);
    if (!id) {
      setError('Enter a valid Google Sheets URL or spreadsheet ID.');
      return;
    }
    await openSpreadsheet(id);
  };

  const handleTabClick = async (tabTitle: string) => {
    if (!selectedSpreadsheet) return;
    setLoadingTabTitle(tabTitle);
    setError(null);
    try {
      await onSelectGoogleSheet(
        selectedSpreadsheet.id,
        selectedSpreadsheet.title,
        tabTitle,
        selectedSpreadsheet.webViewLink
      );
      onClose();
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthError();
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Failed to load sheet tab data.'
      );
    } finally {
      setLoadingTabTitle(null);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text) {
        onUploadCsv(file.name, text);
        onClose();
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleOpenUploadedSnapshot = async () => {
    setIsLoadingAttachment(true);
    setError(null);
    try {
      const res = await fetch(
        '/assets/aistudio/inventory_system_-_24.12_0e59603f.2026'
      );
      if (!res.ok) throw new Error('Uploaded file could not be read.');
      const text = await res.text();
      onUploadCsv('inventory_system_-_24.12.2026', text);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not open uploaded CSV.'
      );
    } finally {
      setIsLoadingAttachment(false);
    }
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select Google Sheet"
    >
      <div className="bg-[#111114] border border-[#27272A] rounded-lg w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#27272A] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedSpreadsheet && (
              <button
                type="button"
                onClick={() => setSelectedSpreadsheet(null)}
                className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#27272A] transition-colors"
                aria-label="Back to spreadsheet list"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#FAFAFA] truncate">
                {selectedSpreadsheet
                  ? selectedSpreadsheet.title
                  : 'Select an Inventory Spreadsheet'}
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                {selectedSpreadsheet
                  ? 'Choose which sheet tab to audit'
                  : 'Browse your Google Drive or paste a Google Sheets link'}
              </p>
            </div>
          </div>
          {canClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#27272A] transition-colors"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="mx-6 mt-4 px-3.5 py-2.5 rounded-md border border-red-500/40 bg-red-950/50 text-xs text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Body */}
        {selectedSpreadsheet ? (
          <div className="p-6 overflow-y-auto flex-1">
            <div className="border border-[#27272A] rounded-lg divide-y divide-[#27272A] bg-[#18181B]">
              {selectedSpreadsheet.tabs.map((tab) => {
                const isBusy = loadingTabTitle === tab.title;
                return (
                  <button
                    key={tab.sheetId}
                    type="button"
                    disabled={loadingTabTitle !== null}
                    onClick={() => handleTabClick(tab.title)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#27272A] transition-colors disabled:opacity-60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#FAFAFA] truncate">
                        {tab.title}
                      </p>
                      <p className="text-xs text-[#A1A1AA] font-mono tabular-nums mt-0.5">
                        {tab.rowCount.toLocaleString()} rows · {tab.columnCount}{' '}
                        columns
                      </p>
                    </div>
                    {isBusy ? (
                      <Loader2 className="w-4 h-4 text-[#F97316] animate-spin shrink-0" />
                    ) : (
                      <ArrowRight className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-6 flex flex-col gap-5 overflow-hidden flex-1">
            {/* Search & Refresh */}
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Google Drive spreadsheets by name..."
                  className="w-full h-10 pl-9 pr-3 text-sm border border-[#3F3F46] rounded-md bg-[#0D0D10] text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <button
                type="submit"
                className="h-10 px-4 text-sm font-semibold bg-[#F97316] text-[#09090B] rounded-md hover:bg-[#FB923C] transition-colors whitespace-nowrap shrink-0"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => loadFiles(searchQuery)}
                disabled={isLoadingFiles}
                className="h-10 w-10 flex items-center justify-center border border-[#3F3F46] bg-[#18181B] rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-[#52525B] transition-colors shrink-0"
                aria-label="Refresh spreadsheets"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoadingFiles ? 'animate-spin' : ''}`}
                />
              </button>
            </form>

            {/* File List */}
            <div className="flex-1 overflow-y-auto border border-[#27272A] bg-[#0D0D10] rounded-lg min-h-[200px]">
              {isLoadingFiles || isLoadingTabs ? (
                <div className="divide-y divide-[#1F1F23]">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="px-4 py-3.5 flex items-center gap-3 animate-pulse"
                    >
                      <div className="w-4 h-4 bg-[#27272A] rounded" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3.5 w-2/5 bg-[#27272A] rounded" />
                        <div className="h-3 w-1/4 bg-[#18181B] rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : files.length === 0 ? (
                <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-6 py-8">
                  <FileSpreadsheet className="w-8 h-8 text-[#3F3F46] mb-2.5" strokeWidth={1.5} />
                  <p className="text-sm font-medium text-[#FAFAFA]">
                    No spreadsheets found
                  </p>
                  <p className="text-xs text-[#A1A1AA] mt-1 max-w-xs">
                    {searchQuery
                      ? 'Try a different search term or paste a Google Sheets link below.'
                      : 'Create or share a spreadsheet in Google Drive, or paste a sheet URL below.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#1F1F23]">
                  {files.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => openSpreadsheet(file.id)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-[#18181B] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FileSpreadsheet
                          className="w-4 h-4 text-[#F97316] shrink-0"
                          strokeWidth={1.75}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#FAFAFA] truncate">
                            {file.name}
                          </p>
                          <p className="text-xs text-[#A1A1AA] mt-0.5 truncate">
                            {[
                              file.owners?.[0]?.displayName,
                              file.modifiedTime
                                ? `Updated ${formatDate(file.modifiedTime)}`
                                : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#71717A] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Paste Sheet URL / ID */}
            <form onSubmit={handleUrlOpen} className="pt-1">
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Or open by Google Sheets URL / ID
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full h-9 pl-9 pr-3 text-xs font-mono border border-[#3F3F46] rounded-md bg-[#0D0D10] text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none focus:border-[#F97316]"
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-3.5 text-xs font-medium border border-[#3F3F46] bg-[#18181B] rounded-md text-[#FAFAFA] hover:border-[#F97316] transition-colors whitespace-nowrap shrink-0"
                >
                  Open Link
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Footer: local CSV alternatives */}
        <div className="px-6 py-3.5 border-t border-[#27272A] bg-[#18181B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleCsvFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload CSV file
            </button>
            <span className="text-[#3F3F46]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              disabled={isLoadingAttachment}
              onClick={handleOpenUploadedSnapshot}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FB923C] hover:text-[#FDBA74] hover:underline disabled:opacity-60"
            >
              {isLoadingAttachment
                ? 'Opening file...'
                : 'Open attached inventory_system_-_24.12.2026'}
            </button>
          </div>
          {canClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
