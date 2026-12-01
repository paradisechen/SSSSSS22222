/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ClipboardPaste, Delete, Globe, Search, X } from 'lucide-react';
import type { AdaptivePalette } from '../types/skyline';
import type { Switch2LayoutMetrics } from '../utils/rp5Layout';
import { vibrateSoftToggle } from '../utils/haptics';
import { SwitchPdfIcon } from './SwitchPdfIcons';

interface SwitchKeyboardModalProps {
  title: string;
  initialValue: string;
  palette: AdaptivePalette;
  metrics: Switch2LayoutMetrics;
  isUrlMode?: boolean;
  placeholder?: string;
  onConfirm: (val: string) => void;
  onClose: () => void;
}

const ROW_1 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const ROW_2 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
const ROW_3 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'];
const ROW_4 = ['z', 'x', 'c', 'v', 'b', 'n', 'm'];
const ACTION_ROW = ['CAP', 'SYM', 'SPACE', 'DEL', 'OK'];

export function SwitchKeyboardModal({
  title,
  initialValue,
  palette,
  isUrlMode = false,
  placeholder,
  onConfirm,
  onClose,
}: SwitchKeyboardModalProps) {
  const [value, setValue] = useState(initialValue);
  const [cursorPos, setCursorPos] = useState(initialValue.length);
  const [inputFocused, setInputFocused] = useState(false);
  const [uppercase, setUppercase] = useState(false);
  const [symbols, setSymbols] = useState(false);
  const [focusRow, setFocusRow] = useState(1);
  const [focusCol, setFocusCol] = useState(0);
  const [pasteNotice, setPasteNotice] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const safeCursor = Math.max(0, Math.min(cursorPos, value.length));

  const insertTextAtCursor = useCallback((txt: string) => {
    vibrateSoftToggle();
    setValue((v) => {
      const pos = Math.max(0, Math.min(cursorPos, v.length));
      return v.slice(0, pos) + txt + v.slice(pos);
    });
    setCursorPos((p) => p + txt.length);
  }, [cursorPos]);

  const handlePasteClipboard = useCallback(async () => {
    vibrateSoftToggle();
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const clip = (await navigator.clipboard.readText()) || '';
        const cleaned = clip.trim();
        if (cleaned) {
          setValue((v) => {
            const pos = Math.max(0, Math.min(cursorPos, v.length));
            return v.slice(0, pos) + cleaned + v.slice(pos);
          });
          setCursorPos((p) => p + cleaned.length);
          setPasteNotice('Pasted');
          window.setTimeout(() => setPasteNotice(''), 1400);
          return;
        }
      }
      inputRef.current?.focus();
      setPasteNotice('Ctrl+V');
      window.setTimeout(() => setPasteNotice(''), 1800);
    } catch {
      inputRef.current?.focus();
      setPasteNotice('Ctrl+V');
      window.setTimeout(() => setPasteNotice(''), 1800);
    }
  }, [cursorPos]);

  const handleKey = useCallback(
    (ch: string) => {
      const formatted = uppercase && !symbols ? ch.toUpperCase() : ch;
      insertTextAtCursor(formatted);
    },
    [insertTextAtCursor, symbols, uppercase]
  );

  const handleBackspace = useCallback(() => {
    setValue((v) => {
      const pos = Math.max(0, Math.min(cursorPos, v.length));
      if (pos === 0) return v;
      return v.slice(0, pos - 1) + v.slice(pos);
    });
    setCursorPos((p) => Math.max(0, p - 1));
  }, [cursorPos]);

  const handleClear = useCallback(() => {
    vibrateSoftToggle();
    setValue('');
    setCursorPos(0);
    setFocusRow(-1);
    setFocusCol(0);
  }, []);

  const currentRows = symbols
    ? [
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
        ['@', '#', '$', '_', '&', '-', '+', '(', ')', '/'],
        ['*', '"', "'", ':', ';', '!', '?', ',', '.'],
      ]
    : [ROW_1, ROW_2, ROW_3, ROW_4];

  const topBtnCount = value ? 2 : 1;

  useEffect(() => {
    const getRowLength = (r: number) => {
      if (r === -1) return topBtnCount;
      return r < currentRows.length ? currentRows[r].length : ACTION_ROW.length;
    };

    const activateFocused = () => {
      if (focusRow === -1) {
        if (value && focusCol === 0) {
          handleClear();
        } else {
          void handlePasteClipboard();
        }
        return;
      }
      if (focusRow < currentRows.length) {
        const row = currentRows[focusRow];
        const ch = row[Math.min(focusCol, row.length - 1)];
        if (ch) handleKey(ch);
      } else {
        const act = ACTION_ROW[Math.min(focusCol, ACTION_ROW.length - 1)];
        if (act === 'CAP') setUppercase((u) => !u);
        else if (act === 'SYM') {
          setSymbols((s) => !s);
          setFocusRow(0);
          setFocusCol(0);
        } else if (act === 'SPACE') handleKey(' ');
        else if (act === 'DEL') handleBackspace();
        else if (act === 'OK') onConfirm(value);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target?.tagName === 'INPUT';
      const lower = e.key.toLowerCase();

      if (e.key === 'CapsLock' || e.key === 'F3') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setUppercase((u) => !u);
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (inInput) {
          target?.blur();
        } else {
          onClose();
        }
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const nextRow = focusRow <= -1 ? currentRows.length : focusRow - 1;
        setFocusRow(nextRow);
        setFocusCol((c) => Math.min(c, getRowLength(nextRow) - 1));
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        const nextRow = focusRow >= currentRows.length ? -1 : focusRow + 1;
        setFocusRow(nextRow);
        setFocusCol((c) => Math.min(c, getRowLength(nextRow) - 1));
        return;
      }
      if (e.key === 'ArrowLeft') {
        if (inInput) {
          setCursorPos((p) => Math.max(0, p - 1));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        const len = getRowLength(focusRow);
        setFocusCol((c) => (c - 1 + len) % len);
        return;
      }
      if (e.key === 'ArrowRight') {
        if (inInput) {
          setCursorPos((p) => Math.min(value.length, p + 1));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        const len = getRowLength(focusRow);
        setFocusCol((c) => (c + 1) % len);
        return;
      }

      if (e.key === 'Select') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onConfirm(value);
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (inInput) {
          onConfirm(value);
        } else {
          activateFocused();
        }
        return;
      }

      if (!inInput) {
        if (lower === 'x') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          handleBackspace();
          return;
        }
        if (lower === 'y') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          handleKey(' ');
          return;
        }
        if (lower === 'q' || e.key === '[') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setCursorPos((p) => Math.max(0, p - 1));
          return;
        }
        if (lower === 'e' || e.key === ']') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setCursorPos((p) => Math.min(value.length, p + 1));
          return;
        }
        if (lower === 'b') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          onClose();
          return;
        }
        if (lower === 'a' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          activateFocused();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    currentRows,
    focusCol,
    focusRow,
    handleBackspace,
    handleClear,
    handleKey,
    handlePasteClipboard,
    onClose,
    onConfirm,
    topBtnCount,
    value,
  ]);

  const clearFocused = focusRow === -1 && Boolean(value) && focusCol === 0;
  const pasteFocused = focusRow === -1 && focusCol === (value ? 1 : 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="switch-keyboard-modal"
      className="animate-ns2-fade absolute inset-0 z-50 bg-black/55 backdrop-blur-xl flex flex-col items-center justify-end p-6 select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-3xl rounded-2xl p-5 flex flex-col gap-4 shadow-2xl backdrop-blur-2xl"
        style={{
          backgroundColor: palette.overlaySheetBg ? `${palette.overlaySheetBg}E6` : 'rgba(26, 29, 38, 0.9)',
          border: `2px solid ${palette.borderPrimary}`,
          color: palette.overlayText || '#FFFFFF',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="font-ud-bold text-base shrink-0">{title}</div>
          <div className="flex items-center flex-wrap justify-end gap-3 text-xs font-ud-medium text-white/90">
            <span className="inline-flex items-center gap-1.5">
              <SwitchPdfIcon button="A" size={17} />
              <span>Select</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <SwitchPdfIcon button="B" size={17} />
              <span>Cancel</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <SwitchPdfIcon button="X" size={17} />
              <span>Delete</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <SwitchPdfIcon button="Y" size={17} />
              <span>Space</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1 rounded-full hover:bg-white/10 cursor-pointer text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="relative flex items-center gap-2">
          <div className="relative flex-1 flex items-center">
            <input
              ref={inputRef}
              type="text"
              value={value}
              placeholder={placeholder}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              onClick={(e) => {
                const sel = (e.target as HTMLInputElement).selectionStart;
                if (typeof sel === 'number') setCursorPos(sel);
              }}
              onChange={(e) => {
                setValue(e.target.value);
                const sel = e.target.selectionStart;
                setCursorPos(typeof sel === 'number' ? sel : e.target.value.length);
              }}
              className={`w-full px-4 py-3 rounded-xl text-lg font-mono-tabular bg-black/40 border border-white/20 focus:outline-none focus:border-[#4FD1FF] ${
                inputFocused ? 'text-white' : 'text-transparent caret-transparent'
              }`}
            />
            {!inputFocused && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-4 right-4 flex items-center text-lg font-mono-tabular text-white overflow-hidden whitespace-pre"
              >
                {value ? (
                  <>
                    <span>{value.slice(0, safeCursor)}</span>
                    <span className="inline-block w-[2.5px] h-5 bg-[#4FD1FF] animate-pulse shrink-0" />
                    <span>{value.slice(safeCursor)}</span>
                  </>
                ) : (
                  <span className="text-white/35 text-sm">
                    {placeholder || 'Type or paste...'}
                  </span>
                )}
              </div>
            )}
          </div>

          {value && (
            <button
              type="button"
              data-testid="keyboard-clear-btn"
              aria-label="Clear"
              onMouseEnter={() => {
                setFocusRow(-1);
                setFocusCol(0);
              }}
              onClick={handleClear}
              className={`shrink-0 w-12 h-12 rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95 border-2 ${
                clearFocused
                  ? 'bg-[#2A2F3D] border-[#4FD1FF] text-white scale-105'
                  : 'bg-white/15 hover:bg-white/25 text-white border-white/15'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            data-testid="keyboard-paste-btn"
            aria-label={pasteNotice || 'Paste'}
            title={pasteNotice || 'Paste'}
            onMouseEnter={() => {
              setFocusRow(-1);
              setFocusCol(value ? 1 : 0);
            }}
            onClick={() => void handlePasteClipboard()}
            className={`shrink-0 w-12 h-12 rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95 border-2 ${
              pasteFocused
                ? 'bg-[#2A2F3D] border-[#4FD1FF] text-white scale-105'
                : 'bg-white/15 hover:bg-white/25 text-white border-white/15'
            }`}
          >
            <ClipboardPaste className="w-5 h-5 text-[#4FD1FF]" />
          </button>
        </div>

        {isUrlMode && (
          <div className="flex items-center flex-wrap gap-1.5">
            {['https://', 'https://watched.cx/', 'https://fli.cx/', '.com', '.m3u8', '.mp4', '/'].map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => insertTextAtCursor(tok)}
                className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs font-mono-tabular text-white/90 cursor-pointer border border-white/10 active:scale-95"
              >
                {tok}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 pt-1">
          {currentRows.map((row, rIdx) => (
            <div key={rIdx} className="flex items-center justify-center gap-1.5">
              {row.map((ch, cIdx) => {
                const label = uppercase && !symbols ? ch.toUpperCase() : ch;
                const isFocused = focusRow === rIdx && focusCol === cIdx;
                return (
                  <button
                    key={ch}
                    type="button"
                    onMouseEnter={() => {
                      setFocusRow(rIdx);
                      setFocusCol(cIdx);
                    }}
                    onClick={() => handleKey(ch)}
                    className={`flex-1 py-3 rounded-lg text-base font-ud-bold text-white cursor-pointer shadow-sm transition-transform active:scale-95 border-2 ${
                      isFocused
                        ? 'bg-[#2A2F3D] border-[#4FD1FF] scale-105'
                        : 'bg-white/10 hover:bg-white/20 border-transparent'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ))}

          <div className="flex items-center gap-2 pt-1">
            {ACTION_ROW.map((act, cIdx) => {
              const isFocused = focusRow === currentRows.length && focusCol === cIdx;
              if (act === 'CAP') {
                return (
                  <button
                    key={act}
                    type="button"
                    onMouseEnter={() => {
                      setFocusRow(currentRows.length);
                      setFocusCol(cIdx);
                    }}
                    onClick={() => setUppercase((u) => !u)}
                    className={`px-4 py-3 rounded-lg text-xs font-ud-bold text-white cursor-pointer border-2 ${
                      isFocused ? 'bg-[#2A2F3D] border-[#4FD1FF] scale-105' : 'bg-white/15 hover:bg-white/25 border-transparent'
                    }`}
                  >
                    {uppercase ? 'ABC' : 'abc'}
                  </button>
                );
              }
              if (act === 'SYM') {
                return (
                  <button
                    key={act}
                    type="button"
                    onMouseEnter={() => {
                      setFocusRow(currentRows.length);
                      setFocusCol(cIdx);
                    }}
                    onClick={() => setSymbols((s) => !s)}
                    className={`px-4 py-3 rounded-lg text-xs font-ud-bold text-white cursor-pointer flex items-center gap-1 border-2 ${
                      isFocused ? 'bg-[#2A2F3D] border-[#4FD1FF] scale-105' : 'bg-white/15 hover:bg-white/25 border-transparent'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{symbols ? 'ABC' : '123!?'}</span>
                  </button>
                );
              }
              if (act === 'SPACE') {
                return (
                  <button
                    key={act}
                    type="button"
                    onMouseEnter={() => {
                      setFocusRow(currentRows.length);
                      setFocusCol(cIdx);
                    }}
                    onClick={() => handleKey(' ')}
                    className={`flex-1 py-3 rounded-lg text-xs font-ud-bold text-white cursor-pointer border-2 ${
                      isFocused ? 'bg-[#2A2F3D] border-[#4FD1FF] scale-105' : 'bg-white/10 hover:bg-white/20 border-transparent'
                    }`}
                  >
                    SPACE
                  </button>
                );
              }
              if (act === 'DEL') {
                return (
                  <button
                    key={act}
                    type="button"
                    onMouseEnter={() => {
                      setFocusRow(currentRows.length);
                      setFocusCol(cIdx);
                    }}
                    onClick={handleBackspace}
                    className={`px-5 py-3 rounded-lg text-white cursor-pointer flex items-center justify-center border-2 ${
                      isFocused ? 'bg-[#2A2F3D] border-[#4FD1FF] scale-105' : 'bg-white/15 hover:bg-white/25 border-transparent'
                    }`}
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                );
              }
              return (
                <button
                  key={act}
                  type="button"
                  aria-label="Search"
                  onMouseEnter={() => {
                    setFocusRow(currentRows.length);
                    setFocusCol(cIdx);
                  }}
                  onClick={() => onConfirm(value)}
                  className={`px-7 py-3 rounded-lg font-ud-bold text-white cursor-pointer flex items-center justify-center border-2 ${
                    isFocused ? 'border-[#4FD1FF] scale-105' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: palette.borderPrimary || '#E60012' }}
                >
                  <Search className="w-5 h-5" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
