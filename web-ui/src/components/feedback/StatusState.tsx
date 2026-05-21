import React from 'react';

interface StatusStateProps {
    title: string;
    actionLabel?: string;
    onAction?: () => void;
    tone?: 'default' | 'error' | 'neutral';
}

const StatusState: React.FC<StatusStateProps> = ({ title, actionLabel, onAction, tone = 'default' }) => (
    <div className={`status-state status-state-${tone}`}>
        <p>{title}</p>
        {actionLabel && onAction ? (
            <button type="button" className="retry-button" onClick={onAction}>
                {actionLabel}
            </button>
        ) : null}
    </div>
);

export default StatusState;
