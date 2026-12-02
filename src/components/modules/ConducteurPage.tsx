"use client";

import React, { useState } from "react";
import {
  HardHat,
  Calendar,
  Clock,
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  CloudRain,
  Sun,
  Cloud,
  Thermometer,
  Users,
  Camera,
  FileText,
  MessageSquare,
  MapPin,
  X,
  Edit3,
  Trash2,
  ClipboardList,
} from "lucide-react";
import { clsx } from "clsx";

interface JournalEntry {
  id: string;
  date: string;
  projectName: string;
  weather: "sun" | "cloud" | "rain" | "cold";
  temperature: number;
  workHours: string;
  personnel: PersonnelEntry[];
  tasks: TaskEntry[];
  incidents: string[];
  notes: string;
  photos: number;
}

interface PersonnelEntry {
  name: string;
  role: string;
  hours: number;
}

interface TaskEntry {
  description: string;
  lot: string;
  status: "fait" | "en_cours" | "bloque";
  progress: number;
}

const WEATHER_CONFIG = {
  sun: { icon: Sun, label: "Ensoleillé", color: "text-yellow-500" },
  cloud: { icon: Cloud, label: "Nuageux", color: "text-slate-400" },
  rain: { icon: CloudRain, label: "Pluie", color: "text-blue-400" },
  cold: { icon: Thermometer, label: "Gel/Froid", color: "text-cyan-400" },
};

const TASK_STATUS = {
  fait: { label: "Fait", color: "bg-green-50 text-green-600 border-green-200" },
  en_cours: { label: "En cours", color: "bg-blue-50 text-blue-600 border-blue-200" },
  bloque: { label: "Bloqué", color: "bg-red-50 text-red-600 border-red-200" },
};

const DEMO_ENTRIES: JournalEntry[] = [
  {
    id: "1",
    date: "2026-03-20",
    projectName: "Villa Moderno",
    weather: "sun",
    temperature: 14,
    workHours: "07:30 - 16:30",
    personnel: [
      { name: "Jean Dupont", role: "Chef de chantier", hours: 9 },
      { name: "Marc Peters", role: "Maçon", hours: 9 },
      { name: "Luc Janssen", role: "Maçon", hours: 9 },
      { name: "Ahmed Ben Ali", role: "Manœuvre", hours: 9 },
    ],
    tasks: [
      { description: "Coulage dalle RDC zone B", lot: "Gros œuvre", status: "fait", progress: 100 },
      { description: "Ferraillage mur pignon Est", lot: "Gros œuvre", status: "en_cours", progress: 60 },
      { description: "Pose châssis cuisine", lot: "Menuiserie ext.", status: "bloque", progress: 0 },
    ],
    incidents: ["Livraison châssis cuisine reportée au 22/03 - fournisseur en retard"],
    notes: "Bonne avancée sur la dalle. Le béton sera sec demain pour décoffrage. Relancer fournisseur châssis.",
    photos: 4,
  },
  {
    id: "2",
    date: "2026-03-19",
    projectName: "Villa Moderno",
    weather: "cloud",
    temperature: 11,
    workHours: "07:30 - 16:00",
    personnel: [
      { name: "Jean Dupont", role: "Chef de chantier", hours: 8.5 },
      { name: "Marc Peters", role: "Maçon", hours: 8.5 },
      { name: "Luc Janssen", role: "Maçon", hours: 8.5 },
    ],
    tasks: [
      { description: "Préparation coffrage dalle RDC zone B", lot: "Gros œuvre", status: "fait", progress: 100 },
      { description: "Pose armatures zone B", lot: "Gros œuvre", status: "fait", progress: 100 },
    ],
    incidents: [],
    notes: "Coffrage prêt pour le coulage demain matin. Commande béton confirmée pour 7h30.",
    photos: 2,
  },
  {
    id: "3",
    date: "2026-03-18",
    projectName: "Résidence Panorama",
    weather: "rain",
    temperature: 8,
    workHours: "08:00 - 15:00",
    personnel: [
      { name: "Philippe Claes", role: "Chef de chantier", hours: 7 },
      { name: "Pierre Leroy", role: "Électricien", hours: 7 },
      { name: "Sophie Martin", role: "Électricienne", hours: 7 },
    ],
    tasks: [
      { description: "Tirage câbles étage 2", lot: "Électricité", status: "fait", progress: 100 },
      { description: "Pose tableau divisionnaire apt 5", lot: "Électricité", status: "en_cours", progress: 40 },
    ],
    incidents: ["Arrêt anticipé à 15h00 - forte pluie, travaux extérieurs impossibles"],
    notes: "Travaux intérieurs uniquement aujourd'hui. Rattrapage prévu vendredi si météo OK.",
    photos: 1,
  },
  {
    id: "4",
    date: "2026-03-17",
    projectName: "Villa Moderno",
    weather: "sun",
    temperature: 13,
    workHours: "07:30 - 16:30",
    personnel: [
      { name: "Jean Dupont", role: "Chef de chantier", hours: 9 },
      { name: "Marc Peters", role: "Maçon", hours: 9 },
      { name: "Équipe plomberie (ST)", role: "Plombier", hours: 8 },
    ],
    tasks: [
      { description: "Montage blocs zone A niveau 1", lot: "Gros œuvre", status: "fait", progress: 100 },
      { description: "Passage canalisations SDB Master", lot: "Plomberie", status: "fait", progress: 100 },
      { description: "Saignées murs séjour", lot: "Électricité", status: "fait", progress: 100 },
    ],
    incidents: [],
    notes: "Bonne journée productive. Coordination plomberie/électricité OK.",
    photos: 3,
  },
];

export default function ConducteurPage() {
  const [entries] = useState<JournalEntry[]>(DEMO_ENTRIES);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedEntries, setExpandedEntries] = useState<Set<string>>(new Set(["1"]));
  const [showAddModal, setShowAddModal] = useState(false);

  const filteredEntries = entries.filter((entry) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        entry.projectName.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q) ||
        entry.tasks.some((t) => t.description.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const toggleEntry = (id: string) => {
    setExpandedEntries((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const totalHours = entries.reduce((sum, e) => sum + e.personnel.reduce((s, p) => s + p.hours, 0), 0);
  const totalIncidents = entries.reduce((sum, e) => sum + e.incidents.length, 0);

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div
          className="rounded-2xl border p-5"
          style={{ backgroundColor: "rgb(var(--bg-secondary))", borderColor: "rgb(var(--border-color))" }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center">
              <ClipboardList className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>Rapports</p>
              <p className="text-2xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>{entries.length}</p>
            </div>
          </div>
        </div>

        <div
          className="rounded-2xl border p-5"
          style={{ backgroundColor: "rgb(var(--bg-secondary))", borderColor: "rgb(var(--border-color))" }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-green-500 flex items-center justify-center">
              <Clock className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>Heures totales</p>
              <p className="text-2xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>{totalHours}h</p>
            </div>
          </div>
        </div>

        <div
          className="rounded-2xl border p-5"
          style={{ backgroundColor: "rgb(var(--bg-secondary))", borderColor: "rgb(var(--border-color))" }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-violet-500 flex items-center justify-center">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>Ouvriers mobilisés</p>
              <p className="text-2xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>
                {new Set(entries.flatMap((e) => e.personnel.map((p) => p.name))).size}
              </p>
            </div>
          </div>
        </div>

        <div
          className="rounded-2xl border p-5"
          style={{ backgroundColor: "rgb(var(--bg-secondary))", borderColor: "rgb(var(--border-color))" }}
        >
          <div className="flex items-center gap-3">
            <div className={clsx(
              "w-10 h-10 rounded-xl flex items-center justify-center",
              totalIncidents > 0
                ? "bg-gradient-to-br from-orange-500 to-red-500"
                : "bg-gradient-to-br from-green-500 to-emerald-500"
            )}>
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>Incidents</p>
              <p className="text-2xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>{totalIncidents}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "rgb(var(--text-muted))" }} />
          <input
            type="text"
            placeholder="Rechercher dans le journal..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field pl-10"
          />
        </div>

        <button onClick={() => setShowAddModal(true)} className="btn-primary">
          <Plus className="w-4 h-4" />
          Nouveau rapport
        </button>
      </div>

      {/* Journal Entries */}
      <div className="space-y-3">
        {filteredEntries.map((entry) => {
          const isExpanded = expandedEntries.has(entry.id);
          const weatherConf = WEATHER_CONFIG[entry.weather];
          const WeatherIcon = weatherConf.icon;

          return (
            <div
              key={entry.id}
              className="rounded-2xl border overflow-hidden"
              style={{
                backgroundColor: "rgb(var(--bg-secondary))",
                borderColor: "rgb(var(--border-color))",
              }}
            >
              {/* Entry Header */}
              <button
                onClick={() => toggleEntry(entry.id)}
                className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors text-left"
              >
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 flex flex-col items-center justify-center text-white flex-shrink-0">
                  <span className="text-lg font-bold leading-none">
                    {new Date(entry.date).getDate()}
                  </span>
                  <span className="text-[9px] uppercase">
                    {new Date(entry.date).toLocaleDateString("fr-BE", { month: "short" })}
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold" style={{ color: "rgb(var(--text-primary))" }}>
                      {entry.projectName}
                    </h3>
                    {entry.incidents.length > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-600 border border-orange-200">
                        {entry.incidents.length} incident{entry.incidents.length > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-4 mt-1 text-xs" style={{ color: "rgb(var(--text-muted))" }}>
                    <span className="flex items-center gap-1">
                      <WeatherIcon className={clsx("w-3.5 h-3.5", weatherConf.color)} />
                      {entry.temperature}°C
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {entry.workHours}
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {entry.personnel.length} pers.
                    </span>
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      {entry.tasks.length} tâches
                    </span>
                    {entry.photos > 0 && (
                      <span className="flex items-center gap-1">
                        <Camera className="w-3 h-3" />
                        {entry.photos} photos
                      </span>
                    )}
                  </div>
                </div>

                {isExpanded ? (
                  <ChevronDown className="w-5 h-5 flex-shrink-0" style={{ color: "rgb(var(--text-muted))" }} />
                ) : (
                  <ChevronRight className="w-5 h-5 flex-shrink-0" style={{ color: "rgb(var(--text-muted))" }} />
                )}
              </button>

              {/* Expanded Content */}
              {isExpanded && (
                <div className="px-5 pb-5 space-y-4 border-t" style={{ borderColor: "rgb(var(--border-color))" }}>
                  {/* Personnel */}
                  <div className="pt-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "rgb(var(--text-muted))" }}>
                      Personnel présent
                    </h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                      {entry.personnel.map((p, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-2 p-2 rounded-lg"
                          style={{ backgroundColor: "rgb(var(--bg-primary))" }}
                        >
                          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-400 to-indigo-400 flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0">
                            {p.name.split(" ").map((n) => n[0]).join("")}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate" style={{ color: "rgb(var(--text-primary))" }}>
                              {p.name}
                            </p>
                            <p className="text-[10px]" style={{ color: "rgb(var(--text-muted))" }}>
                              {p.role} · {p.hours}h
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tasks */}
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "rgb(var(--text-muted))" }}>
                      Travaux réalisés
                    </h4>
                    <div className="space-y-2">
                      {entry.tasks.map((task, i) => {
                        const taskStatus = TASK_STATUS[task.status];
                        return (
                          <div
                            key={i}
                            className="flex items-center gap-3 p-3 rounded-lg"
                            style={{ backgroundColor: "rgb(var(--bg-primary))" }}
                          >
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium" style={{ color: "rgb(var(--text-primary))" }}>
                                {task.description}
                              </p>
                              <p className="text-[10px] mt-0.5" style={{ color: "rgb(var(--text-muted))" }}>
                                Lot: {task.lot}
                              </p>
                            </div>
                            <span className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0", taskStatus.color)}>
                              {taskStatus.label}
                            </span>
                            <div className="w-16 flex-shrink-0">
                              <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                <div
                                  className={clsx(
                                    "h-full rounded-full",
                                    task.progress === 100 ? "bg-green-500" : task.progress > 0 ? "bg-blue-500" : "bg-slate-300"
                                  )}
                                  style={{ width: `${task.progress}%` }}
                                />
                              </div>
                              <p className="text-[9px] text-center mt-0.5" style={{ color: "rgb(var(--text-muted))" }}>
                                {task.progress}%
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Incidents */}
                  {entry.incidents.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider mb-2 text-orange-500">
                        Incidents / Remarques
                      </h4>
                      <div className="space-y-2">
                        {entry.incidents.map((incident, i) => (
                          <div
                            key={i}
                            className="flex items-start gap-2 p-3 rounded-lg bg-orange-50 border border-orange-200"
                          >
                            <AlertTriangle className="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
                            <p className="text-xs text-orange-700">{incident}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Notes */}
                  {entry.notes && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "rgb(var(--text-muted))" }}>
                        Notes du jour
                      </h4>
                      <div className="flex items-start gap-2 p-3 rounded-lg" style={{ backgroundColor: "rgb(var(--bg-primary))" }}>
                        <MessageSquare className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: "rgb(var(--text-muted))" }} />
                        <p className="text-xs leading-relaxed" style={{ color: "rgb(var(--text-secondary))" }}>
                          {entry.notes}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div
            className="w-full max-w-lg rounded-2xl border shadow-xl p-6 max-h-[90vh] overflow-y-auto"
            style={{
              backgroundColor: "rgb(var(--bg-secondary))",
              borderColor: "rgb(var(--border-color))",
            }}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold" style={{ color: "rgb(var(--text-primary))" }}>
                Nouveau rapport de chantier
              </h2>
              <button onClick={() => setShowAddModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" style={{ color: "rgb(var(--text-muted))" }} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                    Date
                  </label>
                  <input type="date" className="input-field" defaultValue={new Date().toISOString().split("T")[0]} />
                </div>
                <div>
                  <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                    Chantier
                  </label>
                  <select className="input-field">
                    <option>Villa Moderno</option>
                    <option>Résidence Panorama</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                    Météo
                  </label>
                  <div className="flex gap-1">
                    {Object.entries(WEATHER_CONFIG).map(([key, config]) => {
                      const WIcon = config.icon;
                      return (
                        <button
                          key={key}
                          className="p-2 rounded-lg border hover:bg-slate-50 transition-colors"
                          style={{ borderColor: "rgb(var(--border-color))" }}
                          title={config.label}
                        >
                          <WIcon className={clsx("w-4 h-4", config.color)} />
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                    Température
                  </label>
                  <input type="number" className="input-field" placeholder="°C" />
                </div>
                <div>
                  <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                    Heures de travail
                  </label>
                  <input type="text" className="input-field" placeholder="07:30 - 16:30" />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                  Notes / Observations
                </label>
                <textarea className="input-field" rows={3} placeholder="Résumé de la journée..." />
              </div>

              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                  Photos
                </label>
                <div
                  className="border-2 border-dashed rounded-xl p-4 text-center cursor-pointer hover:border-blue-400 transition-colors"
                  style={{ borderColor: "rgb(var(--border-color))" }}
                >
                  <Camera className="w-6 h-6 mx-auto mb-1" style={{ color: "rgb(var(--text-muted))" }} />
                  <p className="text-xs" style={{ color: "rgb(var(--text-muted))" }}>
                    Ajouter des photos du chantier
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t" style={{ borderColor: "rgb(var(--border-color))" }}>
              <button onClick={() => setShowAddModal(false)} className="btn-secondary">Annuler</button>
              <button className="btn-primary">
                <Plus className="w-4 h-4" />
                Créer le rapport
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
