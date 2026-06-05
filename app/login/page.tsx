'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Lock, Mail, UserCheck, HeartPulse } from 'lucide-react';
import styles from './login.module.css';

type Role = 'patient' | 'doctor' | 'admin';

export default function LoginPage() {
  const [role, setRole] = useState<Role>('patient');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  // Redirect if already logged in and parse query parameter
  useEffect(() => {
    async function checkUserAndParams() {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const r = params.get('role');
        if (r === 'patient' || r === 'doctor' || r === 'admin') {
          setRole(r);
        }
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', session.user.id)
          .single();
          
        if (profile) {
          redirectBasedOnRole(profile.role as Role);
        }
      }
    }
    checkUserAndParams();
  }, [router]);

  const redirectBasedOnRole = (userRole: Role) => {
    if (userRole === 'patient') {
      router.push('/patient');
    } else if (userRole === 'doctor') {
      router.push('/doctor');
    } else if (userRole === 'admin') {
      router.push('/admin');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        throw new Error(authError.message);
      }

      if (data.user) {
        // Fetch role from profile table
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();

        if (profileError || !profile) {
          await supabase.auth.signOut();
          throw new Error('User profile not found. Please contact support.');
        }

        if (profile.role !== role) {
          await supabase.auth.signOut();
          throw new Error(`Invalid credentials or incorrect portal. Your account is registered as a ${profile.role}.`);
        }

        redirectBasedOnRole(role);
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred during sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`${styles.container} fade-in`}>
      <div className={styles.card}>
        <div className={styles.titleSection}>
          <h1>Digital Health Vault</h1>
          <p>Access your medical records securely</p>
        </div>

        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tab} ${role === 'patient' ? styles.activeTab : ''}`}
            onClick={() => setRole('patient')}
          >
            Patient
          </button>
          <button
            type="button"
            className={`${styles.tab} ${role === 'doctor' ? styles.activeTab : ''}`}
            onClick={() => setRole('doctor')}
          >
            Doctor
          </button>
          <button
            type="button"
            className={`${styles.tab} ${role === 'admin' ? styles.activeTab : ''}`}
            onClick={() => setRole('admin')}
          >
            Admin
          </button>
        </div>

        {error && <div className={styles.error}>{error}</div>}

        <form className={styles.form} onSubmit={handleLogin}>
          <div className={styles.inputGroup}>
            <label htmlFor="email">Email Address</label>
            <div className={styles.inputWrapper}>
              <span className={styles.inputIcon}>
                <Mail size={18} />
              </span>
              <input
                id="email"
                type="email"
                required
                className={styles.input}
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.inputGroup}>
            <label htmlFor="password">Password</label>
            <div className={styles.inputWrapper}>
              <span className={styles.inputIcon}>
                <Lock size={18} />
              </span>
              <input
                id="password"
                type="password"
                required
                className={styles.input}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className={styles.submitBtn}>
            {loading ? 'Signing In...' : `Sign In as ${role}`}
          </button>
        </form>

        {role === 'patient' && (
          <p className={styles.footerText}>
            New patient? <Link href="/register">Register here</Link>
          </p>
        )}
      </div>
    </div>
  );
}
