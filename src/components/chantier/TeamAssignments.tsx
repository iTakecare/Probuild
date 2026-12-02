"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  UserPlus,
  Trash2,
  HardHat,
  Briefcase,
  Wrench,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";
import { clsx } from "clsx";

interface Assignment {
  id: string;
  user_id: string;
  role: string;
  first_name: string;
  last_name: string;
  email: string;
  created_at: string;
}

interface AvailableUser {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
}

const roleConfig: Record<string, { label: string; icon: React.ElementType; color: string; bg: string }> = {
  admin: { label: "Admin", icon: Briefcase, color: "text-purple-400", bg: "bg-purple-500/10" },
  conducteur: { label: "Conducteur", icon: HardHat, color: "text-blue-400", bg: "bg-blue-500/10" },
  commercial: { label: "Commercial", icon: Briefcase, color: "text-green-400", bg: "bg-green-500/10" },
  ouvrier: { label: "Ouvrier", icon: Wrench, color: "text-orange-400", bg: "bg-orange-500/10" },
};

interface TeamAssignmentsProps {
  projectId: string;
}

export default function TeamAssignments({ projectId }: TeamAssignmentsProps) {
  const { profile, isAdmin } = useAuth();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [availableUsers, setAvailableUsers] = useState<AvailableUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState("conducteur");
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchData = useCallback(async () => {
    const supabase = createClient();
    const companyId = profile?.company_id;
    if (!companyId) return;

    // Fetch current assignments
    const { data: assignData } = await supabase
      .from("project_assignments")
      .select("id, user_id, role, created_at")
      .eq("project_id", projectId)
      .eq("company_id", companyId);

    // Fetch profiles for assigned users
    const assignedUserIds = (assignData || []).map((a) => a.user_id);
    let profilesMap = new Map<string, { first_name: string; last_name: string; email: string }>();

    if (assignedUserIds.length > 0) {
      const { data: profiles } = await supabase
        .from("user_profiles")
        .select("id, first_name, last_name, email")
        .in("id", assignedUserIds);
      (profiles || []).forEach((p) => {
        profilesMap.set(p.id, p);
      });
    }

    const enriched: Assignment[] = (assignData || []).map((a) => ({
      ...a,
      first_name: profilesMap.get(a.user_id)?.first_name || "—",
      last_name: profilesMap.get(a.user_id)?.last_name || "—",
      email: profilesMap.get(a.user_id)?.email || "—",
    }));

    setAssignments(enriched);

    // Fetch all users who can be assigned (exclude only those already on THIS project)
    const { data: allUsers } = await supabase
      .from("user_profiles")
      .select("id, first_name, last_name, email, role")
      .eq("company_id", companyId)
      .in("role", ["admin", "conducteur", "ouvrier", "commercial"]);

    const available = (allUsers || []).filter(
      (u) => !assignedUserIds.includes(u.id)
    );
    setAvailableUsers(available);
    setIsLoading(false);
  }, [projectId, profile?.company_id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleAdd = async () => {
    if (!selectedUserId || !profile?.company_id) return;
    setSaving(true);
    setMessage(null);

    const supabase = createClient();
    const { error } = await supabase.from("project_assignments").insert({
      company_id: profile.company_id,
      project_id: projectId,
      user_id: selectedUserId,
      role: selectedRole,
    });

    if (error) {
      setMessage({ type: "error", text: "Erreur lors de l'assignation" });
    } else {
      setMessage({ type: "success", text: "Membre ajouté avec succès" });
      setShowAddModal(false);
      setSelectedUserId("");
      await fetchData();
    }
    setSaving(false);
    setTimeout(() => setMessage(null), 3000);
  };

  const handleRemove = async (assignmentId: string) => {
    if (!confirm("Retirer ce membre du chantier ?")) return;
    setRemoving(assignmentId);
    setMessage(null);

    const supabase = createClient();
    const { error } = await supabase
      .from("project_assignments")
      .delete()
      .eq("id", assignmentId);

    if (error) {
      setMessage({ type: "error", text: "Erreur lors de la suppression" });
    } else {
      setMessage({ type: "success", text: "Membre retiré du chantier" });
      await fetchData();
    }
    setRemoving(null);
    setTimeout(() => setMessage(null), 3000);
  };

  const getInitials = (first: string, last: string) =>
    `${(first || "?")[0]}${(last || "?")[0]}`.toUpperCase();

  if (isLoading) {
    return (
      <div className="glass-card p-12 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-accent-blue" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Message */}
      {message && (
        <div
          className={clsx(
            "flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium",
            message.type === "success"
              ? "bg-green-500/10 text-green-400 border border-green-500/20"
              : "bg-red-500/10 text-red-400 border border-red-500/20"
          )}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <AlertCircle className="w-4 h-4" />
          )}
          {message.text}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-white">Équipe du chantier</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {assignments.length} membre{assignments.length !== 1 ? "s" : ""} assigné{assignments.length !== 1 ? "s" : ""}
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowAddModal(true)}
            className="btn-primary text-xs flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            Ajouter un membre
          </button>
        )}
      </div>

      {/* Team list */}
      {assignments.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <UserPlus className="w-12 h-12 mx-auto text-slate-600 mb-3" />
          <p className="text-sm text-slate-400">Aucun membre assigné</p>
          <p className="text-xs text-slate-600 mt-1">
            Ajoutez des conducteurs, ouvriers ou commerciaux à ce chantier.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {assignments.map((a) => {
            const config = roleConfig[a.role] || roleConfig.ouvrier;
            const Icon = config.icon;
            return (
              <div
                key={a.id}
                className="glass-card p-4 flex items-center gap-4"
              >
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                  {getInitials(a.first_name, a.last_name)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {a.first_name} {a.last_name}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{a.email}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className={clsx("flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full", config.bg, config.color)}>
                      <Icon className="w-3 h-3" />
                      {config.label}
                    </span>
                    <span className="text-[10px] text-slate-600">
                      depuis {new Date(a.created_at).toLocaleDateString("fr-BE")}
                    </span>
                  </div>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => handleRemove(a.id)}
                    disabled={removing === a.id}
                    className="p-2 rounded-lg hover:bg-red-500/10 text-slate-500 hover:text-red-400 transition-colors"
                    title="Retirer du chantier"
                  >
                    {removing === a.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-card p-6 w-full max-w-md space-y-5">
            <h3 className="text-lg font-bold text-white">Ajouter un membre</h3>

            {availableUsers.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-sm text-slate-400">Aucun utilisateur disponible</p>
                <p className="text-xs text-slate-600 mt-1">
                  Tous les conducteurs/ouvriers/commerciaux sont déjà assignés à ce chantier.
                </p>
              </div>
            ) : (
              <>
                {/* Select user */}
                <div>
                  <label className="text-xs font-medium text-slate-400 mb-1.5 block">
                    Membre
                  </label>
                  <select
                    value={selectedUserId}
                    onChange={(e) => {
                      setSelectedUserId(e.target.value);
                      // Auto-set role based on user profile
                      const user = availableUsers.find((u) => u.id === e.target.value);
                      if (user && ["conducteur", "ouvrier", "commercial"].includes(user.role)) {
                        setSelectedRole(user.role);
                      }
                    }}
                    className="input-field"
                  >
                    <option value="">Sélectionner un membre...</option>
                    {availableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.first_name} {u.last_name} — {roleConfig[u.role]?.label || u.role}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Select role on project */}
                <div>
                  <label className="text-xs font-medium text-slate-400 mb-1.5 block">
                    Rôle sur ce chantier
                  </label>
                  <select
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value)}
                    className="input-field"
                  >
                    <option value="conducteur">Conducteur de travaux</option>
                    <option value="ouvrier">Ouvrier</option>
                    <option value="commercial">Commercial</option>
                    <option value="admin">Administrateur</option>
                  </select>
                </div>
              </>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setSelectedUserId("");
                }}
                className="btn-secondary flex-1"
              >
                Annuler
              </button>
              {availableUsers.length > 0 && (
                <button
                  onClick={handleAdd}
                  disabled={!selectedUserId || saving}
                  className="btn-primary flex-1 flex items-center justify-center gap-2"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  Ajouter
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
