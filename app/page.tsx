'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { User, UserCheck, HeartPulse } from 'lucide-react';
import styles from './page.module.css';

export default function Home() {
  const router = useRouter();

  const handleSelectRole = (role: 'patient' | 'doctor') => {
    router.push(`/login?role=${role}`);
  };

  return (
    <div className={`${styles.page} fade-in`}>
      <div className={styles.container}>
        <div className={styles.header}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem', color: 'var(--primary)' }}>
            <HeartPulse size={48} className="pulse-animation" />
          </div>
          <h1>Digital Patient Health Record System</h1>
          <p>
            Secure, encrypted, and decentralized access to your health archives and real-time medical responses.
          </p>
        </div>

        <div className={styles.roleGrid}>
          <div className={styles.roleCard} onClick={() => handleSelectRole('patient')}>
            <div className={styles.iconWrapper}>
              <User size={36} />
            </div>
            <div className={styles.roleTitle}>Patient Portal</div>
            <div className={styles.roleDesc}>
              Access your medical history, download health reports, and request instant emergency assistance.
            </div>
          </div>

          <div className={styles.roleCard} onClick={() => handleSelectRole('doctor')}>
            <div className={styles.iconWrapper}>
              <UserCheck size={36} />
            </div>
            <div className={styles.roleTitle}>Doctor Portal</div>
            <div className={styles.roleDesc}>
              Manage your patients, review medical documents, upload health records, and receive emergency alerts.
            </div>
          </div>
        </div>

        <div className={styles.footer}>
          <span>Powered by Supabase Secure Vault • © 2026 Digital Health System</span>
        </div>
      </div>
    </div>
  );
}
