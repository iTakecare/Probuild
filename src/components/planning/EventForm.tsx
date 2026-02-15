"use client";

import React, { useState } from "react";
import {
  Calendar,
  Clock,
  MapPin,
  Save,
  Loader2,
  Tag,
} from "lucide-react";
import { useAuth } from "@/lib/hooks/useAuth";
import { useCreateEvent, useUpdateEvent } from "@/lib/hooks/useEvents";
import { useProjects } from "@/lib/hooks/useChantiers";
import toast from "react-hot-toast";

const EVENT_TYPES = [
  { value: "meeting", label: "R\u00e9union", color: "bg-green-500" },
  { value: "delivery", label: "Livraison", color: "bg-purple-500" },
  { value: "inspection", label: "Inspection", color: "bg-orange-500" },
  { value: "event", label: "\u00c9v\u00e9nement", color: "bg-blue-500" },
  { value: "task", label: "T\u00e2che", color: "bg-cyan-500" },
  { value: "other", label: "Autre", color: "bg-red-500" },
];

interface EventFormProps {
  eventId?: string;
  initialData?: any;
  defaultDate?: Date;
  onSuccess: () => void;
  onCancel: () => void;
}

export default function EventForm({
  eventId,
  initialData,
  defaultDate,
  onSuccess,
  onCancel,
}: EventFormProps) {
  const { companyId } = useAuth();
  const createEvent = useCreateEvent();
  const updateEvent = useUpdateEvent();
  const { data: projects } = useProjects();
  const projectsList = (projects as any)?.data || (Array.isArray(projects) ? projects : []);

  const isEdit = !!eventId;

  const defaultStartDate = defaultDate
    ? defaultDate.toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const defaultStartTime = defaultDate
    ? `${String(defaultDate.getHours()).padStart(2, "0")}:00`
    : "09:00";

  const [title, setTitle] = useState(initialData?.title || "");
  const [type, setType] = useState(initialData?.type || "event");
  const [projectId, setProjectId] = useState(initialData?.project_id || "");
  const [startDate, setStartDate] = useState(
    initialData?.start_time ? initialData.start_time.slice(0, 10) : defaultStartDate
  );
  const [startTime, setStartTime] = useState(
    initialData?.start_time ? initialData.start_time.slice(11, 16) : defaultStartTime
  );
  const [endDate, setEndDate] = useState(
    initialData?.end_time ? initialData.end_time.slice(0, 10) : defaultStartDate
  );
  const [endTime, setEndTime] = useState(
    initialData?.end_time ? initialData.end_time.slice(11, 16) : "10:00"
  );
  const [allDay, setAllDay] = useState(initialData?.all_day || false);
  const [location, setLocation] = useState(initialData?.location || "");
  const [description, setDescription] = useState(initialData?.description || "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;

    if (!title.trim()) {
      toast.error("Le titre est requis");
      return;
    }

    const startISO = allDay
      ? `${startDate}T00:00:00`
      : `${startDate}T${startTime}:00`;
    const endISO = allDay
      ? `${endDate}T23:59:59`
      : `${endDate}T${endTime}:00`;

    if (new Date(endISO) <= new Date(startISO)) {
      toast.error("La date de fin doit \u00eatre apr\u00e8s la date de d\u00e9but");
      return;
    }

    setSaving(true);
    try {
      const eventData: any = {
        company_id: companyId,
        title,
        type,
        start_time: startISO,
        end_time: endISO,
        all_day: allDay,
        location: location || null,
        description: description || null,
        project_id: projectId || null,
      };

      if (isEdit && eventId) {
        await updateEvent.mutateAsync({ id: eventId, data: eventData });
        toast.success("\u00c9v\u00e9nement mis \u00e0 jour");
      } else {
        await createEvent.mutateAsync(eventData);
        toast.success("\u00c9v\u00e9nement cr\u00e9\u00e9");
      }
      onSuccess();
    } catch (error: any) {
      console.error("Event save error:", error);
      toast.error(error.message || "Erreur lors de la sauvegarde");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Title */}
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1.5">
          Titre *
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex: R\u00e9union de chantier"
          className="input-field w-full"
          autoFocus
        />
      </div>

      {/* Type + Project */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">
            <Tag className="w-3.5 h-3.5 inline mr-1" />
            Type
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="input-field w-full"
          >
            {EVENT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">
            Projet li\u00e9
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="input-field w-full"
          >
            <option value="">Aucun projet</option>
            {projectsList.map((p: any) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* All day checkbox */}
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={allDay}
          onChange={(e) => setAllDay(e.target.checked)}
          className="w-4 h-4 rounded border-slate-600 bg-dashboard-card text-accent-blue focus:ring-accent-blue"
        />
        <span className="text-xs font-medium text-slate-400">Toute la journ\u00e9e</span>
      </label>

      {/* Dates */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">
            <Calendar className="w-3.5 h-3.5 inline mr-1" />
            D\u00e9but
          </label>
          <div className="flex gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }}
              className="input-field flex-1"
            />
            {!allDay && (
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="input-field w-28"
              />
            )}
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">
            <Clock className="w-3.5 h-3.5 inline mr-1" />
            Fin
          </label>
          <div className="flex gap-2">
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              min={startDate}
              className="input-field flex-1"
            />
            {!allDay && (
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="input-field w-28"
              />
            )}
          </div>
        </div>
      </div>

      {/* Location */}
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1.5">
          <MapPin className="w-3.5 h-3.5 inline mr-1" />
          Lieu
        </label>
        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Adresse ou lieu"
          className="input-field w-full"
        />
      </div>

      {/* Description */}
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1.5">
          Description
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="Notes ou d\u00e9tails..."
          className="input-field w-full resize-none"
        />
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-2 border-t border-dashboard-border">
        <button type="button" onClick={onCancel} className="btn-secondary text-sm">
          Annuler
        </button>
        <button type="submit" disabled={saving} className="btn-primary text-sm">
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          {isEdit ? "Mettre \u00e0 jour" : "Cr\u00e9er"}
        </button>
      </div>
    </form>
  );
}
