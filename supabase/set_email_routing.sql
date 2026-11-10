-- Superseded by migration_v12_admin_data_and_email_routing.sql (10 Nov 2026).
-- Client routing: every mailbox goes to iwantykc@csggroup.co.za except
-- Platform Master (techykc@csggroup.co.za). After go-live, change addresses in
-- Admin > Settings instead of running this file.
UPDATE public.platform_settings
SET setting_value = setting_value || '{
      "helpSupport": "iwantykc@csggroup.co.za",
      "billingInvoices": "iwantykc@csggroup.co.za",
      "kitchen": "iwantykc@csggroup.co.za",
      "appSender": "iwantykc@csggroup.co.za",
      "adminBackup": "iwantykc@csggroup.co.za",
      "platformMaster": "techykc@csggroup.co.za"
    }'::jsonb,
    updated_at = NOW()
WHERE setting_key = 'email_routing_directory';

SELECT setting_value FROM public.platform_settings WHERE setting_key = 'email_routing_directory';
