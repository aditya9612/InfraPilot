import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, X } from 'lucide-react';

interface Option {
    id: string | number;
    label: string;
    badge?: string;
    searchKey?: string;
    disabled?: boolean;
}

interface CustomSelectProps {
    label?: string;
    icon?: React.ElementType;
    required?: boolean;
    value?: string | number | null;
    onChange: (val: any) => void;
    options: Option[];
    placeholder?: string;
    searchable?: boolean;
    placement?: 'top' | 'bottom' | 'auto';
    disabled?: boolean;
    error?: string | boolean;
    maxHeight?: string;
    portal?: boolean;
    triggerClassName?: string;
    onDisabledClick?: (option: Option) => void;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
    label,
    icon: Icon,
    required,
    value,
    onChange,
    options,
    placeholder = "Select...",
    searchable = false,
    placement = "auto",
    disabled = false,
    error,
    maxHeight,
    portal = false,
    triggerClassName = "",
    onDisabledClick
}) => {
    const [open, setOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [computedPlacement, setComputedPlacement] = useState<'top' | 'bottom'>(placement === 'top' ? 'top' : 'bottom');
    const [portalCoords, setPortalCoords] = useState<{ top?: number; bottom?: number; left: number; width: number } | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                ref.current &&
                !ref.current.contains(target) &&
                (!menuRef.current || !menuRef.current.contains(target))
            ) {
                setOpen(false);
                setSearchTerm("");
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    const updatePortalPosition = useCallback((resolvedPlacement: 'top' | 'bottom') => {
        if (!ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const width = Math.max(rect.width, 200);
        const left = Math.min(rect.left, Math.max(8, window.innerWidth - width - 8));
        if (resolvedPlacement === 'top') {
            setPortalCoords({
                bottom: window.innerHeight - rect.top + 4,
                left,
                width,
            });
        } else {
            setPortalCoords({
                top: rect.bottom + 4,
                left,
                width,
            });
        }
    }, []);

    useEffect(() => {
        if (!open || !ref.current) return;
        let nextPlacement: 'top' | 'bottom' = 'bottom';
        if (placement === 'top') {
            nextPlacement = 'top';
        } else if (placement === 'bottom') {
            nextPlacement = 'bottom';
        } else {
            const rect = ref.current.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom;
            const spaceAbove = rect.top;

            let parentSpaceBelow = spaceBelow;
            let curr = ref.current.parentElement;
            while (curr && curr !== document.body) {
                const style = window.getComputedStyle(curr);
                if (/(auto|scroll)/.test(style.overflow + style.overflowY)) {
                    const parentRect = curr.getBoundingClientRect();
                    parentSpaceBelow = parentRect.bottom - rect.bottom;
                    break;
                }
                curr = curr.parentElement;
            }

            const effectiveBelow = portal ? spaceBelow : Math.min(spaceBelow, parentSpaceBelow);
            nextPlacement = effectiveBelow < 220 && spaceAbove > effectiveBelow ? 'top' : 'bottom';
        }

        setComputedPlacement(nextPlacement);
        if (!portal) {
            setPortalCoords(null);
            return;
        }

        updatePortalPosition(nextPlacement);
        const handleReposition = () => updatePortalPosition(nextPlacement);
        window.addEventListener("scroll", handleReposition, true);
        window.addEventListener("resize", handleReposition);
        return () => {
            window.removeEventListener("scroll", handleReposition, true);
            window.removeEventListener("resize", handleReposition);
        };
    }, [open, placement, portal, updatePortalPosition]);

    const selectedOption = useMemo(() => {
        if (value === undefined || value === null || value === '') {
            return options.find(o => o.id === '' || o.id === null || o.id === undefined);
        }
        return options.find(o => String(o.id) === String(value));
    }, [options, value]);

    const isPlaceholder = !value || !selectedOption || selectedOption.id === '' || selectedOption.id === null || selectedOption.id === undefined;
    
    const filteredOptions = useMemo(() => {
        if (!searchable || !searchTerm) return options;
        const lowerTerm = searchTerm.toLowerCase();
        return options.filter(o => 
            o.label.toLowerCase().includes(lowerTerm) || 
            (o.searchKey && o.searchKey.toLowerCase().includes(lowerTerm))
        );
    }, [options, searchTerm, searchable]);

    const dropdownClasses = portal
        ? `fixed z-[10050] bg-white border border-slate-200 rounded-xl shadow-xl ${maxHeight || 'max-h-48'} flex flex-col overflow-hidden`
        : `absolute z-[100] left-0 right-0 ${computedPlacement === 'top' ? 'bottom-full mb-1' : 'top-full mt-1'} bg-white border border-slate-200 rounded-xl shadow-xl ${maxHeight || 'max-h-48'} flex flex-col overflow-hidden`;

    const inlineDropdownStyle: React.CSSProperties | undefined = portal && portalCoords
        ? {
            top: portalCoords.top,
            bottom: portalCoords.bottom,
            left: portalCoords.left,
            width: portalCoords.width,
            ...(maxHeight?.includes('px') ? { maxHeight } : {}),
        }
        : maxHeight?.includes('px')
            ? { maxHeight }
            : undefined;

    const dropdownMenu = (
        <div ref={menuRef} className={dropdownClasses} style={inlineDropdownStyle}>
            {searchable && (
                <div className="p-2 border-b border-slate-100 bg-slate-50/50 shrink-0">
                    <div className="relative">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                            placeholder="Search..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            autoFocus
                        />
                    </div>
                </div>
            )}
            <div className="overflow-y-auto overflow-x-hidden flex-1 scrollbar-thin">
                {filteredOptions.length > 0 ? filteredOptions.map(o => {
                    const isSelected = (value === undefined || value === null || value === '')
                        ? (o.id === '' || o.id === null || o.id === undefined)
                        : String(value) === String(o.id);
                    return (
                        <div
                            key={o.id}
                            onClick={() => {
                                if (o.disabled) {
                                    onDisabledClick?.(o);
                                    return;
                                }
                                onChange(o.id);
                                setOpen(false);
                                setSearchTerm("");
                            }}
                            aria-disabled={o.disabled ? "true" : undefined}
                            title={o.label}
                            className={`px-3.5 py-2.5 min-h-[38px] text-xs font-medium transition-colors flex items-center justify-between ${o.disabled ? 'opacity-50 cursor-not-allowed bg-slate-50 text-slate-400' : isSelected ? 'cursor-pointer bg-primary/10 text-primary font-bold' : 'cursor-pointer text-slate-700 hover:bg-slate-50'}`}
                        >
                            <div className="flex flex-col min-w-0">
                                <span className="truncate">{o.label}</span>
                                {o.badge && <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mt-0.5">{o.badge}</span>}
                            </div>
                            {isSelected && <Check className="w-4 h-4 text-primary shrink-0 ml-3" />}
                        </div>
                    );
                }) : (
                    <div className="px-4 py-3 text-sm text-slate-400 text-center italic">
                        No options found
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className={`relative font-inter ${open ? "z-[90]" : ""}`} ref={ref}>
            {label && (
                <label className="block text-sm font-bold text-slate-900 mb-1.5 ml-1 flex items-center gap-1.5">
                    {Icon && <Icon className={`w-4 h-4 ${error ? 'text-rose-500' : 'text-primary'}`} />}
                    {label} {required && <span className="text-rose-500">*</span>}
                </label>
            )}
            <button
                type="button"
                disabled={disabled}
                onClick={() => setOpen(o => !o)}
                className={`w-full px-4 py-2.5 ${disabled ? 'bg-slate-50 opacity-70 cursor-not-allowed' : triggerClassName ? 'cursor-pointer' : 'bg-white cursor-pointer'} border ${error ? 'border-rose-500 ring-2 ring-rose-500/20' : open ? 'border-primary ring-2 ring-primary/20' : 'border-slate-200'} rounded-xl text-sm outline-none transition-all flex items-center justify-between ${isPlaceholder ? 'text-slate-400' : 'text-slate-800'} ${triggerClassName}`}
            >
                <span className={`truncate ${isPlaceholder ? 'text-slate-400 font-normal' : 'text-slate-800 font-medium'}`}>{selectedOption ? selectedOption.label : placeholder}</span>
                <ChevronDown className={`w-4 h-4 shrink-0 ml-2 transition-transform ${open ? 'rotate-180' : ''} ${error ? 'text-rose-400' : open ? 'text-primary' : 'text-slate-400'}`} />
            </button>

            {open && (portal && typeof document !== "undefined" ? createPortal(dropdownMenu, document.body) : dropdownMenu)}
        </div>
    );
};

interface CustomMultiSelectProps {
    label?: string;
    icon?: React.ElementType;
    required?: boolean;
    values: (string | number)[];
    onChange: (vals: any[]) => void;
    options: Option[];
    placeholder?: string;
    searchable?: boolean;
    placement?: 'top' | 'bottom';
    onDisabledClick?: (option: Option) => void;
}

export const CustomMultiSelect: React.FC<CustomMultiSelectProps> = ({
    label,
    icon: Icon,
    required,
    values = [],
    onChange,
    options,
    placeholder = "Select...",
    searchable = false,
    placement = "bottom",
    onDisabledClick
}) => {
    const [open, setOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
                setSearchTerm("");
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    const filteredOptions = useMemo(() => {
        if (!searchable || !searchTerm) return options;
        const lowerTerm = searchTerm.toLowerCase();
        return options.filter(o => 
            o.label.toLowerCase().includes(lowerTerm) || 
            (o.searchKey && o.searchKey.toLowerCase().includes(lowerTerm))
        );
    }, [options, searchTerm, searchable]);

    const dropdownClasses = `absolute z-50 left-0 right-0 ${placement === 'top' ? 'bottom-full mb-1' : 'top-full mt-1'} bg-white border border-slate-200 rounded-xl shadow-xl max-h-60 flex flex-col overflow-hidden`;

    const toggleOption = (id: string | number) => {
        if (values.includes(id)) {
            onChange(values.filter(v => v !== id));
        } else {
            onChange([...values, id]);
        }
    };

    const removeOption = (e: React.MouseEvent, id: string | number) => {
        e.stopPropagation();
        onChange(values.filter(v => v !== id));
    };

    const selectedOptions = options.filter(o => values.includes(o.id));

    return (
        <div className={`relative font-inter ${open ? "z-[90]" : ""}`} ref={ref}>
            {label && (
                <label className="block text-sm font-bold text-slate-900 mb-1.5 ml-1 flex items-center gap-1.5">
                    {Icon && <Icon className="w-4 h-4 text-primary" />}
                    {label} {required && <span className="text-rose-500">*</span>}
                </label>
            )}
            <div
                onClick={() => setOpen(o => !o)}
                className={`w-full px-3 py-2 bg-white border ${open ? 'border-primary ring-2 ring-primary/20' : 'border-slate-200'} rounded-xl min-h-[46px] cursor-pointer outline-none transition-all flex flex-wrap items-center gap-2`}
            >
                {selectedOptions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 flex-1">
                        {selectedOptions.map(so => (
                            <span key={so.id} className="inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded-md bg-primary/10 text-primary text-xs font-bold">
                                {so.label}
                                <span 
                                    onClick={(e) => removeOption(e, so.id)}
                                    className="p-0.5 hover:bg-primary/20 rounded-sm cursor-pointer transition-colors"
                                >
                                    <X className="w-3 h-3" />
                                </span>
                            </span>
                        ))}
                    </div>
                ) : (
                    <span className="text-slate-400 text-sm px-1 flex-1 font-medium">{placeholder}</span>
                )}
                <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180 text-primary' : 'text-slate-400'}`} />
            </div>

            {open && (
                <div className={dropdownClasses}>
                    {searchable && (
                        <div className="p-2 border-b border-slate-100 bg-slate-50/50 shrink-0">
                            <div className="relative">
                                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                                    placeholder="Search..."
                                    value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                    autoFocus
                                />
                            </div>
                        </div>
                    )}
                    <div className="overflow-y-auto overflow-x-hidden flex-1 scrollbar-thin">
                        {filteredOptions.length > 0 ? filteredOptions.map(o => {
                            const isSelected = values.includes(o.id);
                            return (
                                <div
                                    key={o.id}
                                    onClick={() => {
                                        if (o.disabled) {
                                            onDisabledClick?.(o);
                                            return;
                                        }
                                        toggleOption(o.id);
                                    }}
                                    aria-disabled={o.disabled ? "true" : undefined}
                                    className={`px-4 py-2.5 text-sm transition-colors flex items-center justify-between ${o.disabled ? 'opacity-65 cursor-not-allowed bg-rose-50/40 text-slate-500 hover:bg-rose-50/70' : isSelected ? 'cursor-pointer bg-primary/5 text-primary' : 'cursor-pointer text-slate-700 hover:bg-slate-50'}`}
                                >
                                    <div className="flex flex-col">
                                        <span className={`truncate ${isSelected ? 'font-bold' : ''}`}>{o.label}</span>
                                        {o.badge && <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mt-0.5">{o.badge}</span>}
                                    </div>
                                    <div className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ml-3 transition-colors ${isSelected ? 'bg-primary border-primary' : 'border-slate-300'}`}>
                                        {isSelected && <Check className="w-3 h-3 text-white" />}
                                    </div>
                                </div>
                            );
                        }) : (
                            <div className="px-4 py-3 text-sm text-slate-400 text-center italic">
                                No options found
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
