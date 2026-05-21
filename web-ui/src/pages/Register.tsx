import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { registerUser } from '../api/auth/authUser.ts';
import OAuthButtons from '../components/OAuthButtons.tsx';
import { getUserFacingErrorMessage } from '../shared/api/errors';
import '../styles/Register.css';

type RegisterResponse = Awaited<ReturnType<typeof registerUser>>;

const RegisterPage: React.FC = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
    const [emailError, setEmailError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [nameError, setNameError] = useState('');
    const [formError, setFormError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setEmailError('');
        setPasswordError('');
        setNameError('');
        setFormError('');

        if (!email.includes('@')) {
            setEmailError('Enter a valid email.');
            return;
        }

        if (password.length < 6) {
            setPasswordError('Password must contain at least 6 characters.');
            return;
        }

        if (name.trim().length < 2) {
            setNameError('Name must contain at least 2 characters.');
            return;
        }

        setIsSubmitting(true);
        try {
            const response: RegisterResponse = await registerUser(email, password, name);
            if (!response) {
                setFormError('Failed to register.');
                return;
            }

            navigate('/login');
        } catch (error) {
            setFormError(getUserFacingErrorMessage(error, 'Failed to register.'));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="register-container">
            <h1 className="register-title">Create account</h1>
            <form onSubmit={handleSubmit} className="register-form">
                <div className="register-field">
                    <label htmlFor="name" className="register-label">
                        Name:
                    </label>
                    <input
                        type="text"
                        id="name"
                        className={`register-input ${nameError ? 'register-input-error' : ''}`}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        required
                    />
                    {nameError ? <p className="register-error">{nameError}</p> : null}
                </div>
                <div className="register-field">
                    <label htmlFor="email" className="register-label">
                        Email:
                    </label>
                    <input
                        type="email"
                        id="email"
                        className={`register-input ${emailError ? 'register-input-error' : ''}`}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                    />
                    {emailError ? <p className="register-error">{emailError}</p> : null}
                </div>
                <div className="register-field">
                    <label htmlFor="password" className="register-label">
                        Password:
                    </label>
                    <input
                        type="password"
                        id="password"
                        className={`register-input ${passwordError ? 'register-input-error' : ''}`}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        required
                    />
                    {passwordError ? <p className="register-error">{passwordError}</p> : null}
                </div>
                {formError ? <p className="register-error register-error-form">{formError}</p> : null}
                <div className="register-actions">
                    <button type="submit" className="register-submit-button" disabled={isSubmitting}>
                        {isSubmitting ? 'Creating...' : 'Create account'}
                    </button>
                    <p className="register-login-text">
                        Already have an account?{' '}
                        <Link to="/login" className="register-login-link">
                            Sign in
                        </Link>
                    </p>
                </div>
                <OAuthButtons title="Or continue with OAuth" />
            </form>
        </div>
    );
};

export default RegisterPage;
