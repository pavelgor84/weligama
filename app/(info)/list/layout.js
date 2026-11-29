"use client"

import { Inter } from 'next/font/google'

// Font + tokens copied from the reference design
// /home/kali/Downloads/Weligama_info_page/index.html (Inter 400/500/600/700).
const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600', '700'] })

import styles from './lay.module.css';
import './info.globals.css';

export default function RootLayout({ children }) {
  return (


    <html lang="en">
      <body className={inter.className}>
        <a className={styles.skipLink} href="#main">Skip to content</a>

        <header className={styles.siteHeader}>
          <div className={styles.headerInner}>
            <a className={styles.logo} href="/">Ceylon Rooms</a>
            <nav className={styles.mainNav} aria-label="Main navigation">
              <a className={styles.navLink} href="/">Explore villas</a>
              <a className={styles.navLink} href="/admin">Host your villa</a>
              <a className={styles.navSignup} href="/admin">Sign up</a>
            </nav>
          </div>
        </header>

        {children}

        <footer className={styles.siteFooter}>
          <div className={styles.footerInner}>
            <div className={styles.footerGrid}>
              <div>
                <h4 className={styles.footerLabel}>About Us</h4>
                <p className={styles.footerText}>Villas for rent nearby. Affordable and comfortable villas for your perfect vacation experience.</p>
              </div>
              <div>
                <h4 className={styles.footerLabel}>Contact Us</h4>
                <p className={styles.footerText}><a href="mailto:pavelgor@gmail.com">pavelgor@gmail.com</a></p>
              </div>
              <div>
                <h4 className={styles.footerLabel}>Follow Us</h4>
                <ul className={styles.socialLinks}>
                  <li><a href="#">Facebook</a></li>
                  <li><a href="#">Twitter</a></li>
                  <li><a href="#">Instagram</a></li>
                </ul>
              </div>
            </div>
            <p className={styles.copyright}>&copy; {new Date().getFullYear()} Made by Pavel Gorbushin.</p>
          </div>
        </footer>

      </body>

    </html>

  )
}
