import React from 'react';
import { PageSeo } from '../shared/seo/PageSeo';
import '../styles/ContactPage.css';

const ContactPage: React.FC = () => {
    return (
        <div className="contact-page">
            <PageSeo
                title="Contacts"
                description="Contact Petelka to discuss availability, timelines and delivery details."
                path="/contact-info"
            />
            <div className="contact-page-shell">
                <section className="contact-hero">
                    <span className="contact-kicker">Petelka</span>
                    <h1 className="contact-title">Contacts</h1>
                    <p className="contact-lead">
                        Reach out in any convenient way. We can help with product selection, availability, custom orders and delivery details.
                    </p>
                </section>

                <section className="contact-card">
                    <div className="contact-card-header">
                        <h2>Main contacts</h2>
                        <p>We answer by phone, email and messenger depending on what is most convenient for you.</p>
                    </div>

                    <ul className="contact-list">
                        <li className="contact-list-item">
                            <span className="contact-label">Phone</span>
                            <a className="contact-value" href="tel:+79202513222">
                                +7 (920) 251-32-22
                            </a>
                        </li>
                        <li className="contact-list-item">
                            <span className="contact-label">Email</span>
                            <a className="contact-value" href="mailto:petelka52@inbox.ru">
                                petelka52@inbox.ru
                            </a>
                        </li>
                        <li className="contact-list-item">
                            <span className="contact-label">Format</span>
                            <span className="contact-value">Online consultations and order handling by agreement</span>
                        </li>
                    </ul>
                </section>

                <section className="contact-card contact-card-accent">
                    <div className="contact-card-header">
                        <h2>Social channels</h2>
                        <p>If messenger communication is more convenient, choose the channel you already use.</p>
                    </div>

                    <div className="contact-socials">
                        <span className="contact-chip">Telegram</span>
                        <span className="contact-chip">VK</span>
                        <a className="contact-chip" href="https://wa.me/79202513222" target="_blank" rel="noopener noreferrer">
                            WhatsApp
                        </a>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default ContactPage;
