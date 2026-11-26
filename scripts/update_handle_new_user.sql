CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_email text;
  v_domain text;
  v_ip text;
BEGIN
  v_email := LOWER(COALESCE(NEW.email, ''));
  v_domain := split_part(v_email, '@', 2);
  v_ip := NEW.raw_user_meta_data->>'signup_ip';

  -- Allow @gmail.com, @googlemail.com, and official @adspx.com staff
  IF v_domain NOT IN ('gmail.com', 'googlemail.com', 'adspx.com') THEN
    RAISE EXCEPTION 'Registration denied: Only @gmail.com and @adspx.com email addresses are permitted.';
  END IF;

  INSERT INTO public.profiles (
    id, email, full_name, plan_slug, link_limit, can_withdraw, is_banned, signup_ip
  )
  VALUES (
    NEW.id,
    v_email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(v_email, '@', 1)),
    'free',
    50,
    false,
    false,
    v_ip
  )
  ON CONFLICT (id) DO UPDATE SET
    email      = EXCLUDED.email,
    plan_slug  = COALESCE(profiles.plan_slug, 'free'),
    link_limit = COALESCE(profiles.link_limit, 50),
    signup_ip  = COALESCE(profiles.signup_ip, EXCLUDED.signup_ip);

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;
