const { createClient } = require('@supabase/supabase-js');
const config = require('../config');

// Service role key varsa onu kullan (RLS'yi bypass eder), yoksa anon key kullan
const supabaseKey = config.supabaseServiceKey || config.supabaseKey;

const supabase = createClient(config.supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

module.exports = supabase;
