import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

// Read .env.local
const envContent = fs.readFileSync('.env.local', 'utf-8');
const env = {};
envContent.split('\n').forEach(line => {
  const [key, ...rest] = line.split('=');
  if (key && rest.length > 0 && !line.startsWith('#')) {
    env[key.trim()] = rest.join('=').trim();
  }
});

const url = env['NEXT_PUBLIC_SUPABASE_URL'];
const key = env['NEXT_PUBLIC_SUPABASE_ANON_KEY'];

if (!url || !key || url.includes('your-project-id')) {
  console.error("Error: Valid Supabase keys not found in .env.local!");
  process.exit(1);
}

const supabase = createClient(url, key);

async function runTests() {
  console.log("Starting Supabase connection tests...\n");

  const testEmail = `test_${Date.now()}@gmail.com`;
  const testPassword = "TestPassword123!";
  
  // 1. Test Auth Signup
  console.log("1. Testing User Registration...");
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: testEmail,
    password: testPassword,
    options: {
      data: {
        name: "Test Patient",
        role: "patient",
        age: 30,
        blood_group: "O+"
      }
    }
  });

  if (!authData.user) {
    console.error("❌ Auth Error: User object is null. Could not register user.");
    process.exit(1);
  }

  if (!authData.session) {
    console.warn("⚠️ Warning: Session is null. This usually means 'Confirm Email' is turned ON in your Supabase Auth settings.");
    console.warn("Please go to Supabase Dashboard -> Authentication -> Providers -> Email, and turn OFF 'Confirm email' for testing.");
  }
  
  console.log("✅ User registered successfully. ID:", authData.user.id);
  
  // 2. Test Trigger & Profile Creation
  console.log("\n2. Testing Database Trigger (Profile creation)...");
  // Give the trigger a moment to run
  await new Promise(r => setTimeout(r, 1500));
  
  const { data: profileData, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authData.user.id)
    .single();
    
  if (profileError) {
    console.error("❌ Profile Error (This is usually because Email Confirmation is ON, so RLS blocks the read):", profileError.message);
    console.warn("   => Please go to Supabase Dashboard -> Authentication -> Providers -> Email, and turn OFF 'Confirm email', then try again.");
  } else {
    console.log("✅ Profile found! Name:", profileData.name, "Role:", profileData.role);
  }

  // 3. Test Alerts Insert (Patient)
  console.log("\n3. Testing Alerts Insertion...");
  const { data: alertData, error: alertError } = await supabase
    .from('alerts')
    .insert({
      patient_id: authData.user.id,
      issue: 'Test Emergency',
      status: 'pending'
    })
    .select()
    .single();

  if (alertError) {
    console.error("❌ Alert Insert Error:", alertError.message);
  } else {
    console.log("✅ Alert inserted successfully! ID:", alertData.id);
  }

  // 4. Test Storage Access
  console.log("\n4. Testing Storage Access...");
  const { data: storageData, error: storageError } = await supabase
    .storage
    .from('reports')
    .list();
    
  if (storageError) {
    console.error("❌ Storage Error (Did you create the bucket?):", storageError.message);
  } else {
    console.log("✅ Storage accessible!");
  }

  console.log("\n🎉 All tests completed!");
  process.exit(0);
}

runTests();
