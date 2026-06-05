-- ====================================================================
-- SUPABASE DATABASE SETUP SCRIPT
-- Copy and paste this script into the Supabase SQL Editor to set up.
-- ====================================================================

-- 1. Create Profile Roles Enum (Optional but text with CHECK is simpler for migrations)
-- We will use a CHECK constraint on profiles table for simplicity.

-- 2. Create profiles Table
-- This table stores user profile info and links to Supabase auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('patient', 'doctor', 'admin')),
    name TEXT NOT NULL,
    age INTEGER,
    blood_group TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security (RLS) on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. Create reports Table
CREATE TABLE IF NOT EXISTS public.reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    doctor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    report_name TEXT NOT NULL,
    file_path TEXT NOT NULL, -- Path inside the Supabase Storage bucket
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on reports
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- 4. Create alerts Table
CREATE TABLE IF NOT EXISTS public.alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    issue TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on alerts
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;

-- ====================================================================
-- TRIGGERS: AUTOMATIC PROFILE CREATION
-- ====================================================================

-- Function to handle new auth user signups
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role, name, age, blood_group)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'role', 'patient'),
    COALESCE(new.raw_user_meta_data->>'name', 'Unknown User'),
    (new.raw_user_meta_data->>'age')::integer,
    new.raw_user_meta_data->>'blood_group'
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to run after a user is inserted in auth.users
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ====================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ====================================================================

-- --- Profiles Policies ---
CREATE POLICY "Allow public read of profiles"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Allow users to update their own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id);

-- --- Reports Policies ---
CREATE POLICY "Patients can select their own reports"
    ON public.reports FOR SELECT
    TO authenticated
    USING (auth.uid() = patient_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'doctor');

CREATE POLICY "Doctors can insert reports"
    ON public.reports FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'doctor');

CREATE POLICY "Doctors can delete reports"
    ON public.reports FOR DELETE
    TO authenticated
    USING ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'doctor');

-- --- Alerts Policies ---
CREATE POLICY "Patients can view/insert their own alerts"
    ON public.alerts FOR SELECT
    TO authenticated
    USING (auth.uid() = patient_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'doctor');

CREATE POLICY "Patients can insert their own alerts"
    ON public.alerts FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = patient_id);

CREATE POLICY "Doctors can update alerts status"
    ON public.alerts FOR UPDATE
    TO authenticated
    USING ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'doctor');

-- ====================================================================
-- STORAGE BUCKETS SETUP
-- ====================================================================

-- 1. Create bucket if not exists
INSERT INTO storage.buckets (id, name, public) 
VALUES ('reports', 'reports', false)
ON CONFLICT (id) DO NOTHING;

-- 2. Storage RLS Policies
-- Allow authenticated doctors to upload files into the bucket
CREATE POLICY "Doctors can upload reports to storage"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'reports' AND 
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'doctor'
    );

-- Allow doctors to read all reports, and patients to read reports in their own directory
-- (Files will be stored under folder names corresponding to the patient_id UUID: reports/patient_id/filename)
CREATE POLICY "Users can read reports from storage"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'reports' AND (
            (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'doctor' OR
            (storage.foldername(name))[1] = auth.uid()::text
        )
    );

-- Allow doctors to delete objects
CREATE POLICY "Doctors can delete reports from storage"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'reports' AND 
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'doctor'
    );
