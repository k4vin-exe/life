'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ShieldCheck, UserPlus, Mail, Lock, User, PlusCircle, CheckCircle2, AlertCircle } from 'lucide-react';
import styles from './admin.module.css';

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const router = useRouter();

  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success', text: string } | null>(null);

  // Doctors List State
  const [doctors, setDoctors] = useState<any[]>([]);

  const fetchDoctors = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('id, name, email, created_at')
      .eq('role', 'doctor')
      .order('created_at', { ascending: false });
      
    if (data) setDoctors(data);
  };

  useEffect(() => {
    async function checkAdminAccess() {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        router.push('/login');
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', session.user.id)
        .single();

      if (!profile || profile.role !== 'admin') {
        router.push('/patient');
        return;
      }

      setIsAdmin(true);
      await fetchDoctors();
      setLoading(false);
    }
    
    checkAdminAccess();
  }, [router]);

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage(null);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Session expired');

      const response = await fetch('/api/admin/create-doctor', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ email, password, name })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create doctor');
      }

      setMessage({ type: 'success', text: `Doctor ${name} created successfully!` });
      // Reset form
      setEmail('');
      setPassword('');
      setName('');
      
      // Refresh the doctors list
      await fetchDoctors();
      
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading || !isAdmin) {
    return <div className="loading-spinner">Loading Admin Dashboard...</div>;
  }

  return (
    <div className={`${styles.dashboard} fade-in`}>
      <header className={styles.header}>
        <div className={styles.titleWrapper}>
          <ShieldCheck size={32} className={styles.iconAdmin} />
          <h1>Administrator Dashboard</h1>
        </div>
        <p>System Management and Access Control</p>
      </header>

      <div className={styles.contentGrid}>
        
        {/* Create Doctor Card */}
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <UserPlus size={24} />
            <h2>Register New Doctor</h2>
          </div>
          <p className={styles.cardDesc}>
            Create a new doctor account. They will be immediately granted access to the Doctor Portal.
          </p>

          {message && (
            <div className={`${styles.alert} ${message.type === 'success' ? styles.alertSuccess : styles.alertError}`}>
              {message.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              {message.text}
            </div>
          )}

          <form className={styles.form} onSubmit={handleCreateDoctor}>
            <div className={styles.inputGroup}>
              <label>Full Name</label>
              <div className={styles.inputWrapper}>
                <User size={18} className={styles.inputIcon} />
                <input 
                  type="text" 
                  placeholder="Dr. John Doe" 
                  required 
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className={styles.input}
                />
              </div>
            </div>

            <div className={styles.inputGroup}>
              <label>Email Address</label>
              <div className={styles.inputWrapper}>
                <Mail size={18} className={styles.inputIcon} />
                <input 
                  type="email" 
                  placeholder="doctor@healthvault.com" 
                  required 
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className={styles.input}
                />
              </div>
            </div>

            <div className={styles.inputGroup}>
              <label>Temporary Password</label>
              <div className={styles.inputWrapper}>
                <Lock size={18} className={styles.inputIcon} />
                <input 
                  type="password" 
                  placeholder="••••••••" 
                  required 
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className={styles.input}
                  minLength={6}
                />
              </div>
            </div>

            <button type="submit" disabled={isSubmitting} className={styles.submitBtn}>
              {isSubmitting ? 'Creating Account...' : (
                <>
                  <PlusCircle size={18} />
                  <span>Create Doctor Account</span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* List of Registered Doctors */}
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <ShieldCheck size={24} />
            <h2>Registered Doctors</h2>
          </div>
          <p className={styles.cardDesc}>
            Currently active doctor accounts in the system.
          </p>
          
          <div className={styles.listContainer}>
            {doctors.length === 0 ? (
              <p className={styles.emptyState}>No doctors registered yet.</p>
            ) : (
              <ul className={styles.doctorList}>
                {doctors.map(doc => (
                  <li key={doc.id} className={styles.doctorItem}>
                    <div className={styles.doctorInfo}>
                      <span className={styles.doctorName}>{doc.name}</span>
                      <span className={styles.doctorEmail}>{doc.email}</span>
                    </div>
                    <span className={styles.doctorDate}>
                      {new Date(doc.created_at).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

      </div>
    </div>
  );
}
