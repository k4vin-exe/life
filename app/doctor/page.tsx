'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import Layout from '@/components/Layout';
import { Search, FileText, Upload, AlertTriangle, CheckCircle, Eye, Trash2, X, Download } from 'lucide-react';
import styles from './doctor.module.css';

interface Patient {
  id: string;
  name: string;
  age: number;
  blood_group: string;
  email: string;
}

interface Alert {
  id: string;
  patient_id: string;
  issue: string;
  status: string;
  created_at: string;
  patient: {
    name: string;
    age: number;
    blood_group: string;
  } | null;
}

interface Report {
  id: string;
  report_name: string;
  file_path: string;
  created_at: string;
}

export default function DoctorDashboard() {
  const [doctorId, setDoctorId] = useState<string | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeAlert, setActiveAlert] = useState<Alert | null>(null);
  const [loading, setLoading] = useState(true);

  // Upload Modal State
  const [uploadPatient, setUploadPatient] = useState<Patient | null>(null);
  const [reportName, setReportName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // History Modal State
  const [historyPatient, setHistoryPatient] = useState<Patient | null>(null);
  const [patientReports, setPatientReports] = useState<Report[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const router = useRouter();

  useEffect(() => {
    let channel: any;

    async function initializeDashboard() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push('/login');
        return;
      }

      setDoctorId(session.user.id);

      // Verify role is doctor
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', session.user.id)
        .single();

      if (!profile || profile.role !== 'doctor') {
        await supabase.auth.signOut();
        router.push('/login');
        return;
      }

      // Fetch patients
      const { data: patientList } = await supabase
        .from('profiles')
        .select('id, name, age, blood_group, email')
        .eq('role', 'patient')
        .order('name');

      if (patientList) {
        setPatients(patientList);
      }

      // Fetch active alert
      const { data: alertData } = await supabase
        .from('alerts')
        .select(`
          id,
          patient_id,
          issue,
          status,
          created_at,
          patient:profiles!patient_id (name, age, blood_group)
        `)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1);

      if (alertData && alertData.length > 0) {
        setActiveAlert(alertData[0] as any);
      }

      setLoading(false);

      // Realtime listener for emergency alerts
      channel = supabase
        .channel('db-alerts')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'alerts' },
          async (payload: any) => {
            const { data: newAlert } = await supabase
              .from('alerts')
              .select(`
                id,
                patient_id,
                issue,
                status,
                created_at,
                patient:profiles!patient_id (name, age, blood_group)
              `)
              .eq('id', payload.new.id)
              .single();

            if (newAlert && newAlert.status === 'pending') {
              setActiveAlert(newAlert as any);
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'alerts' },
          (payload: any) => {
            if (payload.new.status === 'resolved') {
              setActiveAlert((prev) => (prev?.id === payload.new.id ? null : prev));
            }
          }
        )
        .subscribe();
    }

    initializeDashboard();

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [router]);

  const handleResolveAlert = async () => {
    if (!activeAlert) return;
    try {
      const { error } = await supabase
        .from('alerts')
        .update({ status: 'resolved' })
        .eq('id', activeAlert.id);

      if (error) throw error;
      setActiveAlert(null);
    } catch (err: any) {
      alert('Failed to resolve alert: ' + err.message);
    }
  };

  const handleUploadReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadPatient || !selectedFile || !reportName.trim() || !doctorId) return;
    setUploading(true);

    try {
      // 1. Upload file to Supabase Storage
      const fileExt = selectedFile.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${fileExt}`;
      const filePath = `${uploadPatient.id}/${fileName}`;

      const { error: uploadError, data: uploadData } = await supabase.storage
        .from('reports')
        .upload(filePath, selectedFile);

      if (uploadError) throw uploadError;

      // 2. Insert report metadata into Database
      const { error: dbError } = await supabase.from('reports').insert({
        patient_id: uploadPatient.id,
        doctor_id: doctorId,
        report_name: reportName.trim(),
        file_path: filePath,
      });

      if (dbError) throw dbError;

      alert('Report uploaded successfully!');
      setUploadPatient(null);
      setReportName('');
      setSelectedFile(null);
    } catch (err: any) {
      alert('Error uploading report: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleOpenHistory = async (patient: Patient) => {
    setHistoryPatient(patient);
    setHistoryLoading(true);
    try {
      const { data } = await supabase
        .from('reports')
        .select('id, report_name, file_path, created_at')
        .eq('patient_id', patient.id)
        .order('created_at', { ascending: false });

      if (data) setPatientReports(data);
    } catch (err: any) {
      alert('Error loading reports: ' + err.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleViewReportFile = async (filePath: string) => {
    try {
      const { data, error } = await supabase.storage
        .from('reports')
        .createSignedUrl(filePath, 60);

      if (error) throw error;
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank');
      }
    } catch (err: any) {
      alert('Error viewing file: ' + err.message);
    }
  };

  const handleDeleteReport = async (reportId: string, filePath: string) => {
    if (!confirm('Are you sure you want to delete this report? This cannot be undone.')) return;

    try {
      // Delete from DB first (cascade-ish/direct relation)
      const { error: dbError } = await supabase
        .from('reports')
        .delete()
        .eq('id', reportId);

      if (dbError) throw dbError;

      // Delete from Storage
      await supabase.storage.from('reports').remove([filePath]);

      // Update local state
      setPatientReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch (err: any) {
      alert('Error deleting report: ' + err.message);
    }
  };

  const filteredPatients = patients.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', color: 'var(--text-secondary)' }}>
        Loading Doctor Dashboard...
      </div>
    );
  }

  return (
    <Layout>
      <div className={`${styles.container} fade-in`}>
        {/* Real-time Emergency Alert Banner */}
        {activeAlert && (
          <div className={`${styles.alertBanner} slide-in`}>
            <div className={styles.alertContent}>
              <AlertTriangle className={styles.alertIcon} size={28} />
              <div className={styles.alertText}>
                <span className={styles.alertTitle}>EMERGENCY ALERT FROM PATIENT</span>
                <span className={styles.alertMeta}>
                  <strong>Name:</strong> {activeAlert.patient?.name} • <strong>Age:</strong>{' '}
                  {activeAlert.patient?.age} • <strong>Blood Group:</strong> {activeAlert.patient?.blood_group}
                </span>
                <div className={styles.alertIssue}>
                  <strong>Reported Issue:</strong> {activeAlert.issue}
                </div>
              </div>
            </div>
            <button onClick={handleResolveAlert} className={styles.resolveBtn}>
              <CheckCircle size={18} /> Resolve Alert
            </button>
          </div>
        )}

        {/* Dashboard Title & Search */}
        <div className={styles.controls}>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Patient Directory</h2>
          <div className={styles.searchWrapper}>
            <Search className={styles.searchIcon} size={18} />
            <input
              type="text"
              placeholder="Search patients by name or email..."
              className={styles.searchInput}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Patients Cards */}
        {filteredPatients.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
            No patients found matching your search.
          </div>
        ) : (
          <div className={styles.patientGrid}>
            {filteredPatients.map((patient) => (
              <div key={patient.id} className={styles.patientCard}>
                <div className={styles.patientHeader}>
                  <div>
                    <div className={styles.patientName}>{patient.name}</div>
                    <div className={styles.patientEmail}>{patient.email}</div>
                  </div>
                  <span className={styles.bloodBadge}>{patient.blood_group}</span>
                </div>

                <div className={styles.patientVitals}>
                  <div className={styles.vital}>
                    <span className={styles.vitalLabel}>Age</span>
                    <span className={styles.vitalVal}>{patient.age} yrs</span>
                  </div>
                  <div className={styles.vital}>
                    <span className={styles.vitalLabel}>Role</span>
                    <span className={styles.vitalVal}>Patient</span>
                  </div>
                </div>

                <div className={styles.cardActions}>
                  <button
                    onClick={() => handleOpenHistory(patient)}
                    className={`${styles.actionBtn} styles.btnSecondary`}
                  >
                    <FileText size={16} /> Reports
                  </button>
                  <button
                    onClick={() => setUploadPatient(patient)}
                    className={`${styles.actionBtn} ${styles.btnPrimary}`}
                  >
                    <Upload size={16} /> Upload
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Upload Modal */}
        {uploadPatient && (
          <div className={styles.modalOverlay}>
            <div className={styles.modal}>
              <div className={styles.modalHeader}>
                <h3>Upload Report</h3>
                <button onClick={() => setUploadPatient(null)} className={styles.closeBtn}>
                  <X size={20} />
                </button>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Uploading document for: <strong>{uploadPatient.name}</strong>
              </p>
              <form onSubmit={handleUploadReport} className={styles.form}>
                <div className={styles.inputGroup}>
                  <label htmlFor="repName">Report Title</label>
                  <input
                    id="repName"
                    type="text"
                    required
                    placeholder="E.g., Complete Blood Count (CBC)"
                    className={styles.input}
                    value={reportName}
                    onChange={(e) => setReportName(e.target.value)}
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label htmlFor="fileUp">Document File (PDF/Image)</label>
                  <input
                    id="fileUp"
                    type="file"
                    required
                    accept=".pdf,.png,.jpg,.jpeg"
                    className={styles.fileInput}
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                </div>
                <div className={styles.modalActions}>
                  <button
                    type="button"
                    onClick={() => setUploadPatient(null)}
                    className={`${styles.actionBtn} styles.btnSecondary`}
                    style={{ flex: 'none', padding: '0.5rem 1.25rem' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploading}
                    className={`${styles.actionBtn} ${styles.btnPrimary}`}
                    style={{ flex: 'none', padding: '0.5rem 1.25rem' }}
                  >
                    {uploading ? 'Uploading...' : 'Upload Report'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Reports History Modal */}
        {historyPatient && (
          <div className={styles.modalOverlay}>
            <div className={styles.modal} style={{ maxWidth: '550px' }}>
              <div className={styles.modalHeader}>
                <h3>Report History</h3>
                <button onClick={() => setHistoryPatient(null)} className={styles.closeBtn}>
                  <X size={20} />
                </button>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Medical records for: <strong>{historyPatient.name}</strong>
              </p>

              {historyLoading ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  Loading history...
                </div>
              ) : patientReports.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                  No reports uploaded for this patient.
                </div>
              ) : (
                <div className={styles.reportsList}>
                  {patientReports.map((report) => (
                    <div key={report.id} className={styles.reportItem}>
                      <div>
                        <div className={styles.reportName}>{report.report_name}</div>
                        <div className={styles.reportDate}>
                          Uploaded: {new Date(report.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <div className={styles.reportActions}>
                        <button
                          onClick={() => handleViewReportFile(report.file_path)}
                          className={styles.smallBtn}
                          title="View"
                        >
                          <Eye size={18} />
                        </button>
                        <button
                          onClick={() => handleDeleteReport(report.id, report.file_path)}
                          className={`${styles.smallBtn} ${styles.smallBtnDanger}`}
                          title="Delete"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setHistoryPatient(null)}
                  className={`${styles.actionBtn} ${styles.btnPrimary}`}
                  style={{ flex: 'none', padding: '0.5rem 1.25rem' }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
