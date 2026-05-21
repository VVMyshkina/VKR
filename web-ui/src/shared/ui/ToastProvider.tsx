/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useMemo, useRef, useState } from 'react';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
    id: string;
    kind: ToastKind;
    message: string;
}

interface ToastContextValue {
    pushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const ToastProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const timeoutsRef = useRef<Map<string, number>>(new Map());

    const pushToast = (toast: Omit<ToastItem, 'id'>) => {
        const id = crypto.randomUUID();
        setToasts((current) => [...current, { ...toast, id }]);

        const timeoutId = window.setTimeout(() => {
            setToasts((current) => current.filter((item) => item.id !== id));
            timeoutsRef.current.delete(id);
        }, 3500);

        timeoutsRef.current.set(id, timeoutId);
    };

    const value = useMemo(() => ({ pushToast }), []);

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div className="toast-stack" aria-live="polite" aria-atomic="true">
                {toasts.map((toast) => (
                    <div key={toast.id} className={`toast toast-${toast.kind}`} role="status">
                        {toast.message}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
};

export const useToast = (): ToastContextValue => {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used within ToastProvider');
    }
    return context;
};

