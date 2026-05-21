import React from 'react';
import telegramIcon from '../assets/Telegram_2019_Logo.svg';
import whatsappIcon from '../assets/WhatsApp.svg';
import vkIcon from '../assets/VK.svg';
import { PageSeo } from '../shared/seo/PageSeo';
import '../styles/OrderPage.css';

const OrderPage: React.FC = () => {
    return (
        <div className="order-page">
            <PageSeo
                title="How to order"
                description="Learn how Petelka orders are confirmed, produced and shipped."
                path="/order-info"
            />
            <div className="order-page-shell">
                <section className="order-hero">
                    <span className="order-kicker">Petelka</span>
                    <h1 className="order-title">How to order</h1>
                    <p className="order-lead">
                        We collected the main steps for placing an order, confirming details and shipping the finished item.
                    </p>
                </section>

                <section className="order-steps-grid">
                    <article className="order-step-card">
                        <span className="order-step-number">1</span>
                        <h2>Choose a model</h2>
                        <p>
                            If the item is already in stock, we confirm the address, delivery method and payment, then ship it via Russian Post or CDEK.
                        </p>
                    </article>

                    <article className="order-step-card">
                        <span className="order-step-number">2</span>
                        <h2>Custom order</h2>
                        <p>
                            If you need a different color or your own measurements, we align the details first, then confirm the deposit and production timeline.
                        </p>
                    </article>

                    <article className="order-step-card order-step-card-wide">
                        <span className="order-step-number">3</span>
                        <h2>Production timeline</h2>
                        <ul className="order-timeline-list">
                            <li>Hats, baktus scarves and hoods: 1-2 weeks.</li>
                            <li>Sweaters, cardigans, pullovers and tops: 2-4 weeks.</li>
                            <li>Long coats and dresses: around 4 weeks.</li>
                        </ul>
                    </article>
                </section>

                <section className="order-info-card">
                    <h2>Delivery and contact</h2>
                    <p>
                        When the item is ready, we contact you, confirm the shipment and agree on the most convenient delivery option.
                    </p>

                    <div className="order-contact-row">
                        <a className="order-contact-link" href="tel:+79202513222">
                            +7 (920) 251-32-22
                        </a>
                        <a className="order-contact-link" href="mailto:petelka52@inbox.ru">
                            petelka52@inbox.ru
                        </a>
                    </div>

                    <div className="order-socials" aria-label="Petelka social links">
                        <span aria-label="Telegram">
                            <img src={telegramIcon} alt="Telegram" className="order-social-icon" />
                        </span>
                        <a href="https://wa.me/79202513222" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">
                            <img src={whatsappIcon} alt="WhatsApp" className="order-social-icon" />
                        </a>
                        <span aria-label="VK">
                            <img src={vkIcon} alt="VK" className="order-social-icon" />
                        </span>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default OrderPage;
