import React from 'react';
import { getOAuthStartUrl, type OAuthProvider } from '../utils/auth';
import '../styles/OAuthButtons.css';

interface OAuthButtonsProps {
    title?: string;
}

const providers: Array<{ id: OAuthProvider; label: string }> = [
    { id: 'google', label: 'Google' },
    { id: 'vk', label: 'VK' },
    { id: 'yandex', label: 'Yandex' },
    { id: 'mailru', label: 'Mail.ru' },
];

const OAuthButtons: React.FC<OAuthButtonsProps> = ({ title = 'Continue with social sign-in' }) => {
    const handleProviderClick = (provider: OAuthProvider) => {
        window.location.href = getOAuthStartUrl(provider);
    };

    return (
        <div className="oauth-block">
            <p className="oauth-title">{title}</p>
            <div className="oauth-grid">
                {providers.map((provider) => (
                    <button
                        key={provider.id}
                        type="button"
                        className="oauth-button"
                        onClick={() => handleProviderClick(provider.id)}
                    >
                        {provider.label}
                    </button>
                ))}
            </div>
        </div>
    );
};

export default OAuthButtons;
