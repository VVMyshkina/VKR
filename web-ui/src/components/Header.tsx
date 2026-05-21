import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import logo from '../assets/logo.svg';
import basket from '../assets/basket.svg';
import options from '../assets/options.svg';
import '../styles/Header.css';

interface HeaderProps {
    cartItemCount: number;
    isAuthenticated: boolean;
    isAdmin: boolean;
    onLogout: () => void;
}

const Header: React.FC<HeaderProps> = ({ cartItemCount, isAuthenticated, isAdmin, onLogout }) => {
    const [isNavOpen, setIsNavOpen] = useState(false);

    const toggleNav = (): void => {
        setIsNavOpen((prev) => !prev);
    };

    const closeNav = (): void => {
        setIsNavOpen(false);
    };

    const handleLogout = (): void => {
        closeNav();
        onLogout();
    };

    return (
        <div className="header-container">
            <header className="header">
                <div className="header-top">
                    <div className="logo">
                        <Link to="/" onClick={closeNav}>
                            <img className="logo-svg" src={logo} alt="Petelka" />
                        </Link>
                        <div className="sign-container">
                            <div className="bottom-sign">Изделия ручной работы из пряжи</div>
                            <div className="bottom-sign-2">премиального качества</div>
                        </div>
                    </div>

                    <div className="header-actions">
                        <Link
                            to="/cart"
                            className="cart-link-header"
                            aria-label="Открыть корзину"
                            onClick={closeNav}
                        >
                            <img className="cart-icon-header" src={basket} alt="Корзина" />
                            {cartItemCount > 0 && <span className="cart-count">{cartItemCount}</span>}
                        </Link>
                        <button
                            type="button"
                            className="menu-toggle-button"
                            onClick={toggleNav}
                            aria-label="Открыть меню"
                            aria-expanded={isNavOpen}
                        >
                            <img className="menu-toggle" src={options} alt="" />
                        </button>
                    </div>
                </div>

                <nav className={`main-nav ${isNavOpen ? 'open' : ''}`}>
                    <ul>
                        <li>
                            <Link to="/" onClick={closeNav}>
                                Главная
                            </Link>
                        </li>
                        <li>
                            <Link to="/" onClick={closeNav}>
                                Товары
                            </Link>
                        </li>
                        <li>
                            {isAuthenticated ? (
                                <button type="button" className="main-nav-action" onClick={handleLogout}>
                                    Выйти
                                </button>
                            ) : (
                                <Link to="/login" onClick={closeNav}>
                                    Личный кабинет
                                </Link>
                            )}
                        </li>
                        <li>
                            <Link to="/contact-info" onClick={closeNav}>
                                Контакты
                            </Link>
                        </li>
                        <li>
                            <Link to="/order-info" onClick={closeNav}>
                                Как заказать?
                            </Link>
                        </li>
                        <li>
                            <Link to="/editor" onClick={closeNav}>
                                Конфигуратор
                            </Link>
                        </li>
                        <li>
                            <Link to="/cart" onClick={closeNav}>
                                Корзина
                            </Link>
                        </li>
                        {isAdmin && (
                            <li>
                                <Link to="/admin" onClick={closeNav}>
                                    Администрирование
                                </Link>
                            </li>
                        )}
                    </ul>
                </nav>
            </header>
        </div>
    );
};

export default Header;
