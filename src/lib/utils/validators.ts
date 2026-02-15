import { z } from "zod";

// Client schema
export const clientSchema = z.object({
  first_name: z.string().min(1, "Le prénom est requis"),
  last_name: z.string().min(1, "Le nom est requis"),
  company_name: z.string().optional().nullable(),
  email: z.string().email("Email invalide").optional().or(z.literal("")).nullable(),
  phone: z.string().optional().nullable(),
  mobile: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  postal_code: z
    .string()
    .regex(/^\d{4}$/, "Code postal belge invalide (4 chiffres)")
    .optional()
    .or(z.literal(""))
    .nullable(),
  country: z.string().optional().default("BE"),
  tva_number: z.string().optional().nullable(),
  status: z.enum(["prospect", "client", "vip", "inactif"]).optional().default("prospect"),
  pipeline_stage: z
    .enum(["nouveau", "contacte", "devis_envoye", "negociation", "gagne", "perdu"])
    .optional()
    .default("nouveau"),
  source: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  tags: z.array(z.string()).optional().nullable(),
  assigned_to: z.string().uuid().optional().nullable(),
});

export type ClientFormData = z.input<typeof clientSchema>;

// Devis schema
export const devisSchema = z.object({
  client_id: z.string().uuid("Veuillez sélectionner un client"),
  project_name: z.string().min(1, "Le nom du projet est requis"),
  project_id: z.string().uuid().optional().nullable(),
  tva_rate: z.number().min(0).max(100).default(21),
  discount_percent: z.number().min(0).max(100).default(0),
  validity_days: z.number().min(1).default(30),
  notes: z.string().optional().nullable(),
  conditions: z.string().optional().nullable(),
});

export type DevisFormData = z.infer<typeof devisSchema>;

// Devis item schema
export const devisItemSchema = z.object({
  position: z.number().int().min(1),
  category: z.string().optional().nullable(),
  description: z.string().min(1, "La description est requise"),
  quantity: z.number().min(0.001, "La quantité doit être supérieure à 0"),
  unit: z.string().default("pce"),
  unit_price: z.number().min(0, "Le prix unitaire doit être positif"),
});

export type DevisItemFormData = z.infer<typeof devisItemSchema>;

// Facture schema
export const factureSchema = z.object({
  client_id: z.string().uuid("Veuillez sélectionner un client"),
  devis_id: z.string().uuid().optional().nullable(),
  project_id: z.string().uuid().optional().nullable(),
  type: z.enum(["facture", "acompte", "avoir", "proforma"]).default("facture"),
  tva_rate: z.number().min(0).max(100).default(21),
  due_date: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  payment_terms: z.string().default("30 jours"),
  bank_account: z.string().optional().nullable(),
});

export type FactureFormData = z.infer<typeof factureSchema>;

// Project schema
export const projectSchema = z.object({
  name: z.string().min(1, "Le nom du chantier est requis"),
  client_id: z.string().uuid("Veuillez sélectionner un client"),
  description: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  postal_code: z
    .string()
    .regex(/^\d{4}$/, "Code postal belge invalide")
    .optional()
    .or(z.literal(""))
    .nullable(),
  status: z
    .enum(["planifie", "en_cours", "en_attente", "termine", "en_retard", "annule"])
    .default("planifie"),
  start_date: z.string().optional().nullable(),
  end_date: z.string().optional().nullable(),
  budget: z.number().min(0).default(0),
  margin_target: z.number().min(0).max(100).optional().nullable(),
  tags: z.array(z.string()).optional().nullable(),
});

export type ProjectFormData = z.infer<typeof projectSchema>;

// Task schema
export const taskSchema = z.object({
  title: z.string().min(1, "Le titre est requis"),
  description: z.string().optional().nullable(),
  project_id: z.string().uuid(),
  phase_id: z.string().uuid().optional().nullable(),
  status: z.enum(["todo", "in_progress", "review", "done", "blocked"]).default("todo"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  assigned_to: z.string().uuid().optional().nullable(),
  due_date: z.string().optional().nullable(),
  estimated_hours: z.number().min(0).optional().nullable(),
});

export type TaskFormData = z.infer<typeof taskSchema>;

// Event schema
export const eventSchema = z.object({
  title: z.string().min(1, "Le titre est requis"),
  description: z.string().optional().nullable(),
  project_id: z.string().uuid().optional().nullable(),
  type: z.enum(["event", "meeting", "delivery", "inspection", "task", "other"]).default("event"),
  start_time: z.string().min(1, "La date de début est requise"),
  end_time: z.string().min(1, "La date de fin est requise"),
  all_day: z.boolean().default(false),
  location: z.string().optional().nullable(),
  color: z.string().optional().nullable(),
  assigned_to: z.array(z.string()).default([]),
  reminder_minutes: z.number().optional().nullable(),
});

export type EventFormData = z.infer<typeof eventSchema>;

// Interaction schema
export const interactionSchema = z.object({
  client_id: z.string().uuid(),
  type: z.enum(["call", "email", "meeting", "note", "sms"]),
  subject: z.string().optional().nullable(),
  content: z.string().min(1, "Le contenu est requis"),
  direction: z.enum(["inbound", "outbound"]).optional().nullable(),
  duration_minutes: z.number().min(0).optional().nullable(),
});

export type InteractionFormData = z.infer<typeof interactionSchema>;

// Company settings schema
export const companySchema = z.object({
  name: z.string().min(1, "Le nom de l'entreprise est requis"),
  email: z.string().email("Email invalide").optional().nullable(),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  postal_code: z
    .string()
    .regex(/^\d{4}$/, "Code postal belge invalide")
    .optional()
    .or(z.literal(""))
    .nullable(),
  tva_number: z
    .string()
    .regex(/^BE\d{4}\.\d{3}\.\d{3}$/, "Format TVA belge invalide (BE0123.456.789)")
    .optional()
    .or(z.literal(""))
    .nullable(),
  tva_rate: z.number().min(0).max(100).default(21),
});

export type CompanyFormData = z.infer<typeof companySchema>;

// Registration schema
export const registerSchema = z.object({
  email: z.string().email("Email invalide"),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères"),
  first_name: z.string().min(1, "Le prénom est requis"),
  last_name: z.string().min(1, "Le nom est requis"),
  company_name: z.string().min(1, "Le nom de l'entreprise est requis"),
});

export type RegisterFormData = z.infer<typeof registerSchema>;

// Login schema
export const loginSchema = z.object({
  email: z.string().email("Email invalide"),
  password: z.string().min(1, "Le mot de passe est requis"),
});

export type LoginFormData = z.infer<typeof loginSchema>;

// Payment schema
export const paymentSchema = z.object({
  facture_id: z.string().uuid(),
  amount: z.number().min(0.01, "Le montant doit être supérieur à 0"),
  method: z.enum(["virement", "cheque", "especes", "carte", "autre"]).optional().nullable(),
  reference: z.string().optional().nullable(),
  payment_date: z.string().min(1, "La date est requise"),
  notes: z.string().optional().nullable(),
});

export type PaymentFormData = z.infer<typeof paymentSchema>;

// Supplier schema
export const supplierSchema = z.object({
  name: z.string().min(1, "Le nom est requis"),
  contact_name: z.string().optional().nullable(),
  email: z.string().email("Email invalide").optional().or(z.literal("")).nullable(),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  tva_number: z.string().optional().nullable(),
  type: z.enum(["supplier", "subcontractor"]).default("supplier"),
  specialty: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export type SupplierFormData = z.infer<typeof supplierSchema>;
