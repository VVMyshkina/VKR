import '../styles/Footer.css';
import React from 'react';
import telegramIcon from '../assets/TG.svg';
import whatsappIcon from '../assets/Wup.svg';
import vkIcon from '../assets/VKsvg.svg';
import logo from '../assets/logo.svg';

const Footer: React.FC = () => {
    return (
        <footer className="footer">
            <div className="footer-inner">
                <div className="footer-left">
                    <img src={logo} className="footer-logo" alt="Petelka" />

                    <div className="footer-info">
                        <p>Email: petelka52@inbox.ru</p>
                        <p>Телефон: +7 (920) 251-32-22</p>
                    </div>
                </div>

                <div className="footer-right" aria-label="Социальные сети Petelka">
                    <img src={vkIcon} className="footer-icon" alt="VK" />
                    <img src={telegramIcon} className="footer-icon" alt="Telegram" />
                    <img src={whatsappIcon} className="footer-icon" alt="WhatsApp" />
                </div>
            </div>
        </footer>
    );
};

export default Footer;
