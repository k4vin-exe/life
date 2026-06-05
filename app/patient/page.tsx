'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import Layout from '@/components/Layout';
import { FileText, ExternalLink, AlertOctagon, Heart, Send, X } from 'lucide-react';
import styles from './patient.module.css';

interface Profile {
  id: string;
  name: string;
  age: number;
  blood_group: string;
  email: string;
  role: string;
}

interface Report {
  id: string;
  report_name: string;
  file_path: string;
  created_at: string;
  doctor_id: string;
  doctor: { name: string } | null;
}

interface Alert {
  id: string;
  issue: string;
  status: string;
  created_at: string;
}

export default function PatientDashboard() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [activeAlert, setActiveAlert] = useState<Alert | null>(null);
  const [isAlerting, setIsAlerting] = useState(false);
  const [issue, setIssue] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    async function checkAuthAndFetchData() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push('/login');
        return;
      }

      // Fetch Profile
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (profileError || !profileData || profileData.role !== 'patient') {
        await supabase.auth.signOut();
        router.push('/login');
        return;
      }

      setProfile(profileData);

      // Fetch Reports with joined doctor name
      const { data: reportsData } = await supabase
        .from('reports')
        .select(`
          id,
          report_name,
          file_path,
          created_at,
          doctor_id,
          doctor:profiles!doctor_id (name)
        `)
        .eq('patient_id', session.user.id)
        .order('created_at', { ascending: false });

      if (reportsData) {
        setReports(reportsData as any);
      }

      // Fetch active alert
      const { data: alertData } = await supabase
        .from('alerts')
        .select('*')
        .eq('patient_id', session.user.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1);

      if (alertData && alertData.length > 0) {
        setActiveAlert(alertData[0]);
      }

      setLoading(false);
    }

    checkAuthAndFetchData();
  }, [router]);

  const handleTriggerAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue.trim() || !profile) return;
    setActionLoading(true);

    try {
      const { data, error } = await supabase
        .from('alerts')
        .insert({
          patient_id: profile.id,
          issue: issue.trim(),
          status: 'pending',
        })
        .select()
        .single();

      if (error) throw error;

      setActiveAlert(data);
      setIsAlerting(false);
      setIssue('');
    } catch (err: any) {
      alert('Failed to send alert: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleViewReport = async (filePath: string) => {
    try {
      const { data, error } = await supabase.storage
        .from('reports')
        .createSignedUrl(filePath, 60);

      if (error) throw error;
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank');
      }
    } catch (err: any) {
      alert('Could not open report file: ' + err.message);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', color: 'var(--text-secondary)' }}>
        Loading Dashboard...
      </div>
    );
  }

  return (
    <Layout>
      <div className={`${styles.grid} fade-in`}>
        <div>
          {profile && (
            <div className={styles.profileCard}>
              <h2>Patient Information</h2>
              <div className={styles.profileInfo}>
                <div className={styles.infoGroup}>
                  <label>Full Name</label>
                  <span>{profile.name}</span>
                </div>
                <div className={styles.infoGroup}>
                  <label>Age</label>
                  <span>{profile.age} years</span>
                </div>
                <div className={styles.infoGroup}>
                  <label>Blood Group</label>
                  <span>{profile.blood_group}</span>
                </div>
                <div className={styles.infoGroup}>
                  <label>Email Address</label>
                  <span>{profile.email}</span>
                </div>
              </div>
            </div>
          )}

          <div className={styles.section}>
            <h2>
              <FileText size={20} /> Your Medical Reports
            </h2>
            {reports.length === 0 ? (
              <div className={styles.noReports}>No reports have been uploaded for you yet.</div>
            ) : (
              <div className={styles.reportsList}>
                {reports.map((report) => (
                  <div key={report.id} className={styles.reportItem}>
                    <div className={styles.reportDetails}>
                      <span className={styles.reportIcon}>
                        <FileText size={20} />
                      </span>
                      <div className={styles.reportMeta}>
                        <span className={styles.reportName}>{report.report_name}</span>
                        <span className={styles.reportSub}>
                          By Dr. {report.doctor ? report.doctor.name : 'Unknown'} •{' '}
                          {new Date(report.created_at).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => handleViewReport(report.file_path)}
                      className={styles.viewBtn}
                    >
                      <ExternalLink size={14} /> View
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className={`${styles.section} ${activeAlert ? styles.alertActive : ''}`}>
            <h2>
              <AlertOctagon size={20} /> Emergency Center
            </h2>
            
            {!activeAlert && !isAlerting && (
              <div className={styles.emergencySection}>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Need immediate medical assistance? Click the button below to alert our on-duty medical staff instantly.
                </p>
                <button
                  onClick={() => setIsAlerting(true)}
                  className={`${styles.alertPulseBtn} pulse-animation`}
                >
                  <Heart size={36} fill="white" />
                  <span>ALERT</span>
                </button>
              </div>
            )}

            {isAlerting && (
              <form onSubmit={handleTriggerAlert} className={styles.alertForm}>
                <p style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  Describe your emergency issue:
                </p>
                <textarea
                  required
                  placeholder="E.g., Severe chest pain, trouble breathing..."
                  className={styles.textarea}
                  value={issue}
                  onChange={(e) => setIssue(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={actionLoading}
                  className={styles.alertSubmitBtn}
                >
                  <Send size={16} style={{ marginRight: '0.5rem', display: 'inline-block', verticalAlign: 'middle' }} />
                  {actionLoading ? 'Sending...' : 'Send Emergency Alert'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAlerting(false);
                    setIssue('');
                  }}
                  className={styles.alertCancelBtn}
                >
                  Cancel
                </button>
              </form>
            )}

            {activeAlert && (
              <div className={styles.emergencySection}>
                <div className={styles.activeAlertBanner}>
                  <AlertOctagon size={48} className="pulse-animation" />
                  <span className={styles.activeAlertText}>Emergency Alert Active</span>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Your alert was transmitted at{' '}
                  {new Date(activeAlert.created_at).toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}. Medical personnel are reviewing your records.
                </p>
                <div className={styles.activeAlertDesc}>
                  <strong>Description:</strong> {activeAlert.issue}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
