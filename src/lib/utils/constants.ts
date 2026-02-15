// Client status configuration
export const CLIENT_STATUS_CONFIG = {
  prospect: { label: "Prospect", class: "badge-blue", color: "#3b82f6" },
  client: { label: "Client", class: "badge-green", color: "#22c55e" },
  vip: { label: "VIP", class: "badge-purple", color: "#8b5cf6" },
  inactif: { label: "Inactif", class: "badge-red", color: "#ef4444" },
} as const;

// Pipeline stages
export const PIPELINE_STAGES = [
  { id: "nouveau", label: "Nouveau", color: "#3b82f6" },
  { id: "contacte", label: "Contacté", color: "#8b5cf6" },
  { id: "devis_envoye", label: "Devis envoyé", color: "#f59e0b" },
  { id: "negociation", label: "Négociation", color: "#06b6d4" },
  { id: "gagne", label: "Gagné", color: "#22c55e" },
  { id: "perdu", label: "Perdu", color: "#ef4444" },
] as const;

// Devis status configuration
export const DEVIS_STATUS_CONFIG = {
  brouillon: { label: "Brouillon", class: "badge bg-slate-500/10 text-slate-400" },
  envoye: { label: "Envoyé", class: "badge-blue" },
  accepte: { label: "Accepté", class: "badge-green" },
  refuse: { label: "Refusé", class: "badge-red" },
  expire: { label: "Expiré", class: "badge-orange" },
} as const;

// Facture status configuration
export const FACTURE_STATUS_CONFIG = {
  brouillon: { label: "Brouillon", class: "badge bg-slate-500/10 text-slate-400" },
  envoyee: { label: "Envoyée", class: "badge-blue" },
  payee: { label: "Payée", class: "badge-green" },
  en_retard: { label: "En retard", class: "badge-red" },
  annulee: { label: "Annulée", class: "badge bg-slate-500/10 text-slate-400" },
  partiellement_payee: { label: "Partielle", class: "badge-orange" },
} as const;

// Project status configuration
export const PROJECT_STATUS_CONFIG = {
  planifie: { label: "Planifié", class: "badge-purple", color: "#8b5cf6" },
  en_cours: { label: "En cours", class: "badge-blue", color: "#3b82f6" },
  en_attente: { label: "En attente", class: "badge-orange", color: "#f59e0b" },
  termine: { label: "Terminé", class: "badge-green", color: "#22c55e" },
  en_retard: { label: "En retard", class: "badge-red", color: "#ef4444" },
  annule: { label: "Annulé", class: "badge bg-slate-500/10 text-slate-400", color: "#64748b" },
} as const;

// Task status configuration
export const TASK_STATUS_CONFIG = {
  todo: { label: "À faire", class: "badge-blue" },
  in_progress: { label: "En cours", class: "badge-orange" },
  review: { label: "Validation", class: "badge-purple" },
  done: { label: "Fait", class: "badge-green" },
  blocked: { label: "Bloqué", class: "badge-red" },
} as const;

// Task priority configuration
export const TASK_PRIORITY_CONFIG = {
  low: { label: "Basse", color: "bg-green-500", textColor: "text-green-400" },
  medium: { label: "Moyenne", color: "bg-orange-500", textColor: "text-orange-400" },
  high: { label: "Haute", color: "bg-red-500", textColor: "text-red-400" },
  urgent: { label: "Urgente", color: "bg-red-600", textColor: "text-red-300" },
} as const;

// Event types
export const EVENT_TYPES = [
  { id: "event", label: "Événement", color: "#3b82f6" },
  { id: "meeting", label: "Réunion", color: "#22c55e" },
  { id: "delivery", label: "Livraison", color: "#8b5cf6" },
  { id: "inspection", label: "Inspection", color: "#f59e0b" },
  { id: "task", label: "Tâche", color: "#06b6d4" },
  { id: "other", label: "Autre", color: "#64748b" },
] as const;

// Document categories
export const DOCUMENT_CATEGORIES = [
  { id: "plan", label: "Plans", icon: "FileText", color: "text-purple-400 bg-purple-500/10" },
  { id: "devis", label: "Devis", icon: "FileText", color: "text-blue-400 bg-blue-500/10" },
  { id: "rapport", label: "Rapports", icon: "FileText", color: "text-green-400 bg-green-500/10" },
  { id: "photo", label: "Photos", icon: "Image", color: "text-orange-400 bg-orange-500/10" },
  { id: "nit_cstc", label: "NIT CSTC", icon: "FileText", color: "text-cyan-400 bg-cyan-500/10" },
  { id: "diu", label: "DIU", icon: "FileText", color: "text-pink-400 bg-pink-500/10" },
  { id: "cahier_charges", label: "Cahier des charges", icon: "FileText", color: "text-yellow-400 bg-yellow-500/10" },
  { id: "other", label: "Autre", icon: "File", color: "text-slate-400 bg-slate-500/10" },
] as const;

// Units for devis items
export const DEVIS_UNITS = [
  { id: "pce", label: "pce" },
  { id: "m2", label: "m²" },
  { id: "m3", label: "m³" },
  { id: "ml", label: "ml" },
  { id: "kg", label: "kg" },
  { id: "h", label: "h" },
  { id: "forfait", label: "forfait" },
  { id: "ens", label: "ens" },
] as const;

// Interaction types
export const INTERACTION_TYPES = [
  { id: "call", label: "Appel", icon: "Phone" },
  { id: "email", label: "Email", icon: "Mail" },
  { id: "meeting", label: "Rendez-vous", icon: "Calendar" },
  { id: "note", label: "Note", icon: "FileText" },
  { id: "sms", label: "SMS", icon: "MessageSquare" },
] as const;

// Belgian TVA rates
export const TVA_RATES = [
  { rate: 21, label: "21% (standard)" },
  { rate: 6, label: "6% (rénovation)" },
  { rate: 0, label: "0% (exonéré)" },
] as const;

// Payment methods
export const PAYMENT_METHODS = [
  { id: "virement", label: "Virement bancaire" },
  { id: "cheque", label: "Chèque" },
  { id: "especes", label: "Espèces" },
  { id: "carte", label: "Carte bancaire" },
  { id: "autre", label: "Autre" },
] as const;

// User roles
export const USER_ROLES = [
  { id: "admin", label: "Administrateur", description: "Accès complet à la plateforme" },
  { id: "conducteur", label: "Conducteur de travaux", description: "Gestion des chantiers et équipes" },
  { id: "ouvrier", label: "Ouvrier", description: "Accès aux tâches et planning" },
  { id: "client", label: "Client", description: "Accès au portail client uniquement" },
] as const;
