import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authUser } from '../api/auth/authUser.ts';
import OAuthButtons from '../components/OAuthButtons.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { getUserFacingErrorMessage } from '../shared/api/errors';
import '../styles/Login.css';

const LoginPage: React.FC = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [emailError, setEmailError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [formError, setFormError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { token, setToken } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (token) {
            navigate('/');
        }
    }, [navigate, token]);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setEmailError('');
        setPasswordError('');
        setFormError('');

        if (!email.includes('@')) {
            setEmailError('Enter a valid email.');
            return;
        }

        if (password.length < 6) {
            setPasswordError('Password must contain at least 6 characters.');
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await authUser(email, password);
            if (!response.token) {
                setFormError('Invalid email or password.');
                return;
            }

            setToken(response.token);
            navigate('/');
        } catch (error) {
            setFormError(getUserFacingErrorMessage(error, 'Failed to sign in.'));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="login-container">
            <h1 className="login-title">Sign in</h1>
            <form onSubmit={handleSubmit} className="login-form">
                <div className="login-field">
                    <label htmlFor="email" className="login-label">
                        Email:
                    </label>
                    <input
                        type="email"
                        id="email"
                        className={`login-input ${emailError ? 'login-input-error' : ''}`}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                    />
                    {emailError ? <p className="login-error">{emailError}</p> : null}
                </div>
                <div className="login-field">
                    <label htmlFor="password" className="login-label">
                        Password:
                    </label>
                    <input
                        type="password"
                        id="password"
                        className={`login-input ${passwordError ? 'login-input-error' : ''}`}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        required
                    />
                    {passwordError ? <p className="login-error">{passwordError}</p> : null}
                </div>
                {formError ? <p className="login-error login-error-form">{formError}</p> : null}
                <div className="login-actions">
                    <button type="submit" className="login-submit-button" disabled={isSubmitting}>
                        {isSubmitting ? 'Signing in...' : 'Sign in'}
                    </button>
                    <span className="login-forgot-password">Use OAuth below if you prefer.</span>
                </div>
                <p className="login-register-text">
                    Need an account?{' '}
                    <Link to="/register" className="login-register-link">
                        Register
                    </Link>
                </p>
                <OAuthButtons />
            </form>
        </div>
    );
};

export default LoginPage;
