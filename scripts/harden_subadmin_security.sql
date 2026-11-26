-- 1. HARDEN APP_SETTINGS (Protect 5% our_adsterra_url, injection rates, NowPayments API keys)
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view app_settings" ON app_settings;
DROP POLICY IF EXISTS "as_admin_all" ON app_settings;
DROP POLICY IF EXISTS "Admins can update app settings" ON app_settings;
DROP POLICY IF EXISTS "Admins can view app settings" ON app_settings;
DROP POLICY IF EXISTS "Super admins only select app_settings" ON app_settings;
DROP POLICY IF EXISTS "Super admins only update app_settings" ON app_settings;

CREATE POLICY "Super admins only select app_settings" ON app_settings
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Super admins only update app_settings" ON app_settings
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
    )
  );

-- 2. HARDEN CLICKS (Drop wide-open public access so 5% ours clicks cannot be queried by non-super-admins)
DROP POLICY IF EXISTS "All access clicks" ON clicks;

-- 3. HARDEN USER_ROLES (Drop wide-open policies so non-admins cannot inspect/change other users' roles)
DROP POLICY IF EXISTS "Users can view own roles" ON user_roles;
DROP POLICY IF EXISTS "Admins manage roles" ON user_roles;

-- 4. HARDEN UPGRADE_REQUESTS (Drop wide-open public policy)
DROP POLICY IF EXISTS "All manage upgrade_requests" ON upgrade_requests;
