'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { HeartPulse, LogOut, User as UserIcon } from 'lucide-react';
import styles from './Layout.module.css';

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const [profile, setProfile] = useState<{ name: string; role: string } | null>(null);
  const router = useRouter();

  useEffect(() => {
    async function getProfile() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        // Not logged in, redirect will be handled by page routing if necessary
        return;
      }
      
      const { data, error } = await supabase
        .from('profiles')
        .select('name, role')
        .eq('id', session.user.id)
        .single();
        
      if (!error && data) {
        setProfile(data);
      }
    }
    
    getProfile();
    
    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        router.push('/login');
      } else if (session) {
        const { data } = await supabase
          .from('profiles')
          .select('name, role')
          .eq('id', session.user.id)
          .single();
        if (data) setProfile(data);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  return (
    <div className={styles.wrapper}>
      <nav className={styles.navbar}>
        <div className={styles.logo}>
          <span className={styles.logoIcon}>
            <HeartPulse size={28} />
          </span>
          <span>Digital Health Vault</span>
        </div>
        {profile && (
          <div className={styles.navLinks}>
            <div className={styles.userInfo}>
              <UserIcon size={16} />
              <span>{profile.name}</span>
              <span className={`${styles.userRole} ${
                profile.role === 'patient' ? styles.rolePatient : 
                profile.role === 'doctor' ? styles.roleDoctor : styles.roleAdmin
              }`}>
                {profile.role}
              </span>
            </div>
            <button className={styles.logoutBtn} onClick={handleLogout}>
              <LogOut size={16} />
              <span>Logout</span>
            </button>
          </div>
        )}
      </nav>
      <main className={styles.mainContent}>
        {children}
      </main>
    </div>
  );
}
