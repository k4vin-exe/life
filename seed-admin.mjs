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
const serviceRoleKey = env['SUPABASE_SERVICE_ROLE_KEY'];

if (!url || !serviceRoleKey) {
  console.error("❌ Error: SUPABASE_SERVICE_ROLE_KEY or URL not found in .env.local!");
  process.exit(1);
}

// Instantiate with Service Role Key
const supabaseAdmin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function seedAdmin() {
  console.log("Seeding Admin account...\n");

  const email = 'admin@123.com';
  const password = 'Admin123';

  // 1. Create the Admin User
  console.log(`Creating user: ${email}...`);
  const { data: adminData, error: adminError } = await supabaseAdmin.auth.admin.createUser({
    email: email,
    password: password,
    email_confirm: true,
    user_metadata: {
      role: 'admin',
      name: 'System Administrator'
    }
  });

  if (adminError) {
    if (adminError.message.includes('already registered')) {
      console.log(`⚠️ User ${email} already exists. Skipping creation.`);
      process.exit(0);
    }
    console.error("❌ Failed to create admin:", adminError.message);
    process.exit(1);
  }

  console.log("✅ Admin user created! ID:", adminData.user.id);
  
  // Wait a moment for trigger to run
  await new Promise(r => setTimeout(r, 1000));

  // 2. Verify Profile Trigger
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('role, name')
    .eq('id', adminData.user.id)
    .single();

  if (profileError || !profile) {
    console.error("❌ Failed to verify admin profile:", profileError?.message);
    process.exit(1);
  }

  if (profile.role !== 'admin') {
    console.log(`⚠️ Profile role is ${profile.role}. Forcing update to 'admin'...`);
    await supabaseAdmin.from('profiles').update({ role: 'admin' }).eq('id', adminData.user.id);
    console.log("✅ Profile role updated to 'admin'.");
  } else {
    console.log("✅ Admin profile verified. Role:", profile.role);
  }

  console.log("\n🎉 Admin setup complete!");
}

seedAdmin();
