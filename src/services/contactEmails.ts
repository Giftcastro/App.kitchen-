/**
 * The support and billing addresses customers see on screens, invoices and PDFs.
 * They come from Admin > Settings > Email Routing Directory (database setting
 * email_routing_directory, read through the contact_emails() function).
 * CartContext loads them after sign-in (fetchContactEmailsFromDb); screens read
 * them here, so an admin change reaches every screen without an app update.
 * This file has no database code, so PDF and invoice code can use it anywhere.
 */
import { useEffect, useState } from 'react';
import { EmailRoutingDirectory } from '../types';

export type ContactEmails = Pick<EmailRoutingDirectory, 'helpSupport' | 'billingInvoices'>;

/** The client's mailboxes, used only until the database answers. */
export const DEFAULT_ROUTING_DIRECTORY: EmailRoutingDirectory = {
  helpSupport: 'iwantykc@csggroup.co.za',
  billingInvoices: 'iwantykc@csggroup.co.za',
  kitchen: 'iwantykc@csggroup.co.za',
  appSender: 'iwantykc@csggroup.co.za',
  adminBackup: 'iwantykc@csggroup.co.za',
  platformMaster: 'techykc@csggroup.co.za',
};

let current: ContactEmails = {
  helpSupport: DEFAULT_ROUTING_DIRECTORY.helpSupport,
  billingInvoices: DEFAULT_ROUTING_DIRECTORY.billingInvoices,
};
const listeners = new Set<(emails: ContactEmails) => void>();

const isEmail = (value: unknown): value is string =>
  typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const getContactEmails = (): ContactEmails => current;

/** Applies addresses from the database. Invalid or missing values keep the current ones. */
export function setContactEmails(next: Partial<ContactEmails> | null | undefined): void {
  if (!next) return;
  current = {
    helpSupport: isEmail(next.helpSupport) ? next.helpSupport.trim() : current.helpSupport,
    billingInvoices: isEmail(next.billingInvoices) ? next.billingInvoices.trim() : current.billingInvoices,
  };
  listeners.forEach((listener) => listener(current));
}

export function useContactEmails(): ContactEmails {
  const [emails, setEmails] = useState<ContactEmails>(current);
  useEffect(() => {
    listeners.add(setEmails);
    setEmails(current);
    return () => {
      listeners.delete(setEmails);
    };
  }, []);
  return emails;
}
