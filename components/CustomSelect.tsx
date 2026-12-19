
import React, { useState, useRef, useEffect, useLayoutEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

const CUSTOM_SELECT_OPEN_EVENT = 'arms-custom-select-open';

interface Option {
  value: string | number;
  label: string;
  className?: string; // Support for custom styling (indentation, colors)
}

interface CustomSelectProps {
  value: string | number;
  onChange: (value: any) => void;
  options: (Option | string | number)[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  /** Render the dropdown menu in a fixed-position portal so scrolling popups cannot clip it. */
  usePortal?: boolean;
  /** Compact trigger styling for narrow/inline rows. */
  compact?: boolean;
  /** Accessible label for the trigger button. */
  ariaLabel?: string;
}

const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = "Select",
  className = "",
  disabled = false,
  usePortal = false,
  compact = false,
  ariaLabel
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [portalStyle, setPortalStyle] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const instanceId = useId();
  const { t } = useLanguage();

  const normalizedOptions: Option[] = options.map(opt => {
    if (typeof opt === 'string' || typeof opt === 'number') {
      return { value: opt, label: String(opt) };
    }
    return opt as Option;
  });

  const selectedOption = normalizedOptions.find(o => String(o.value) === String(value));

  const updatePortalPosition = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 8;
    const gap = 6;
    const spaceBelow = viewportH - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const estimatedHeight = Math.min(256, Math.max(56, normalizedOptions.length * 42 + 16));
    const openUpward = spaceBelow < Math.min(estimatedHeight, 180) && spaceAbove > spaceBelow;
    const availableHeight = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(120, Math.min(256, availableHeight));
    const width = Math.min(viewportW - margin * 2, Math.max(rect.width, compact ? 148 : rect.width));
    let left = rect.left;
    if (left + width > viewportW - margin) {
      left = Math.max(margin, viewportW - width - margin);
    }
    if (left < margin) left = margin;

    setPortalStyle(
      openUpward
        ? { bottom: viewportH - rect.top + gap, left, width, maxHeight }
        : { top: rect.bottom + gap, left, width, maxHeight }
    );
  };

  useLayoutEffect(() => {
    if (usePortal && isOpen) {
      updatePortalPosition();
    } else if (!isOpen) {
      setPortalStyle(null);
    }
  }, [usePortal, isOpen, normalizedOptions.length, compact]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleOtherOpen = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      if (customEvent.detail !== instanceId) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside, { passive: true });
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener(CUSTOM_SELECT_OPEN_EVENT, handleOtherOpen);

    if (usePortal) {
      const handleReposition = (event: Event) => {
        if (event.type === 'scroll' && menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) {
          return;
        }
        updatePortalPosition();
      };
      window.addEventListener("resize", handleReposition);
      window.addEventListener("scroll", handleReposition, true);
      return () => {
        document.removeEventListener("mousedown", handleOutside);
        document.removeEventListener("touchstart", handleOutside);
        document.removeEventListener("keydown", handleKeyDown);
        window.removeEventListener(CUSTOM_SELECT_OPEN_EVENT, handleOtherOpen);
        window.removeEventListener("resize", handleReposition);
        window.removeEventListener("scroll", handleReposition, true);
      };
    }

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(CUSTOM_SELECT_OPEN_EVENT, handleOtherOpen);
    };
  }, [isOpen, usePortal, instanceId, normalizedOptions.length, compact]);

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      window.dispatchEvent(new CustomEvent(CUSTOM_SELECT_OPEN_EVENT, { detail: instanceId }));
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  const renderOptions = (isPortalMenu: boolean) => (
    <div
      className={`${isPortalMenu ? '' : 'max-h-64'} overflow-y-auto overscroll-contain scrollbar-thin scrollbar-thumb-gold-500/30 scrollbar-track-transparent p-1.5 space-y-1`}
      style={isPortalMenu && portalStyle ? { maxHeight: `${portalStyle.maxHeight}px` } : undefined}
    >
      {normalizedOptions.map((opt, index) => {
        const isSelected = String(opt.value) === String(value);
        return (
          <div
            key={`${opt.value}-${index}`}
            role="option"
            aria-selected={isSelected}
            onClick={() => {
              onChange(opt.value);
              setIsOpen(false);
            }}
            className={`
              flex items-center justify-between px-3 ${compact ? 'min-h-[40px] py-2 text-xs' : 'py-2.5 text-sm'} rounded-lg cursor-pointer transition-all duration-200 group
              ${isSelected 
                  ? 'bg-gold-500 text-black font-bold shadow-md' 
                  : 'text-gray-300 hover:bg-white/5 hover:text-white active:bg-white/10'}
              ${opt.className || ''} 
            `}
          >
            <span className={`truncate ${isSelected ? '' : 'group-hover:translate-x-1 transition-transform duration-200'}`}>
              {opt.label}
            </span>
            {isSelected && <Check size={14} className="ml-2 shrink-0 animate-in zoom-in duration-200" />}
          </div>
        );
      })}
      {normalizedOptions.length === 0 && (
        <div className="p-4 text-gray-500 text-center text-xs italic">{t('noOptions')}</div>
      )}
    </div>
  );

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button 
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={handleToggle}
        className={`
          w-full flex justify-between items-center text-left
          bg-slate-800 border transition-all duration-300 rounded-lg
          ${compact ? 'px-2.5 py-2 text-xs whitespace-nowrap' : 'px-4 py-3 text-sm'}
          font-medium shadow-sm relative overflow-hidden group
          ${disabled ? 'opacity-50 cursor-not-allowed border-gray-700 bg-gray-800' : 'hover:border-gold-500/50 hover:shadow-[0_0_15px_rgba(212,175,55,0.1)]'}
          ${isOpen ? 'border-gold-500 ring-1 ring-gold-500/50 text-white' : 'border-military-600 text-gray-200'}
        `}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-gold-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"/>
        
        <span className={`block truncate relative z-10 min-w-0 ${!selectedOption ? 'text-gray-400' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        
        <ChevronDown 
          size={compact ? 14 : 16} 
          className={`${compact ? 'ml-1.5' : 'ml-2'} shrink-0 text-gold-500 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${isOpen ? 'rotate-180 scale-110' : 'rotate-0'}`} 
        />
      </button>

      {/* Dropdown Menu */}
      {usePortal ? (
        isOpen && portalStyle && typeof document !== 'undefined' && createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: portalStyle.top !== undefined ? `${portalStyle.top}px` : undefined,
              bottom: portalStyle.bottom !== undefined ? `${portalStyle.bottom}px` : undefined,
              left: `${portalStyle.left}px`,
              width: `${portalStyle.width}px`,
              zIndex: 9999
            }}
            className="bg-slate-900 border border-gold-500/30 rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.85)] overflow-hidden backdrop-blur-md"
          >
            {renderOptions(true)}
          </div>,
          document.body
        )
      ) : (
        <div
          ref={menuRef}
          className={`
            absolute left-0 w-full mt-2 origin-top-right bg-slate-900 border border-gold-500/30 rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)] 
            overflow-hidden z-[100] transition-all duration-200 ease-out transform backdrop-blur-md
            ${isOpen ? 'opacity-100 scale-100 translate-y-0 visible' : 'opacity-0 scale-95 -translate-y-2 invisible pointer-events-none'}
          `}
        >
          {renderOptions(false)}
        </div>
      )}
    </div>
  );
};

export default CustomSelect;
