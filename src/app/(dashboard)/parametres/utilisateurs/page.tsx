"use client";

import React, { useState } from "react";
import Header from "@/components/layout/Header";
import { Users, Plus, Mail, Shield, MoreHorizontal, Crown, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { formatDate, getInitials } from "@/lib/utils/format";
import { USER_ROLES } from "@/lib/utils/constants";
import Modal from "@/components/ui/Modal";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

const roleBadge: Record<string, { label: string; class: string; icon: typeof Shield }> = {
  admin: { label: "Administrateur", class: "badge-purple", icon: Crown },
  conducteur: { label: "Conducteur", class: "badge-blue", icon: Shield },
  ouvrier: { label: "Ouvrier", class: "badge-green", icon: Shield },
};

export default function UtilisateursRoute() {
  const { companyId } = useAuth();
  const supabase = createClient();
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("conducteur");

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["team-members", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("user_profiles")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  return (
    <>
      <Header title="Utilisateurs" subtitle="Gestion de l'équipe" />
      <div className="p-6 lg:p-8">
        <div className="space-y-6 animate-fadeIn">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Membres de l&apos;équipe</h3>
              <p className="text-xs text-slate-500 mt-0.5">{(members as any[]).length} membre{(members as any[]).length > 1 ? "s" : ""}</p>
            </div>
            <button className="btn-primary" onClick={() => setShowInviteModal(true)}>
              <Plus className="w-4 h-4" />
              Inviter un membre
            </button>
          </div>

          {isLoading ? (
            <LoadingSkeleton variant="card" count={3} />
          ) : (members as any[]).length === 0 ? (
            <div className="glass-card p-8 text-center">
              <Users className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <p className="text-sm text-slate-400">Aucun membre trouvé</p>
            </div>
          ) : (
            <div className="glass-card overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-dashboard-border">
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Membre</th>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Rôle</th>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Depuis</th>
                    <th className="px-6 py-4"></th>
                  </tr>
                </thead>
                <tbody>
                  {(members as any[]).map((member: any) => {
                    const badge = roleBadge[member.role] || { label: member.role, class: "badge-blue", icon: Shield };
                    const BadgeIcon = badge.icon;
                    return (
                      <tr key={member.id} className="table-row">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent-blue/20 to-accent-purple/20 flex items-center justify-center text-sm font-bold text-accent-blue border border-accent-blue/10">
                              {getInitials(member.first_name || "", member.last_name || "")}
                            </div>
                            <div>
                              <p className="text-sm font-medium text-white">
                                {member.first_name} {member.last_name}
                              </p>
                              <p className="text-xs text-slate-500">{member.email || "—"}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`${badge.class} flex items-center gap-1.5 w-fit`}>
                            <BadgeIcon className="w-3 h-3" />
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-sm text-slate-500">
                            {member.created_at ? formatDate(member.created_at) : "—"}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <button className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white">
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Invite Modal */}
          <Modal isOpen={showInviteModal} onClose={() => setShowInviteModal(false)} title="Inviter un membre" size="md">
            <div className="p-6 space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Email</label>
                <input
                  type="email"
                  className="input-field"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="collaborateur@email.be"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Rôle</label>
                <select className="input-field" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                  <option value="conducteur">Conducteur de travaux</option>
                  <option value="ouvrier">Ouvrier</option>
                  <option value="admin">Administrateur</option>
                </select>
              </div>
              <p className="text-xs text-slate-500">
                Un email d&apos;invitation sera envoyé au collaborateur pour rejoindre votre espace.
              </p>
              <div className="flex justify-end gap-3">
                <button className="btn-secondary" onClick={() => setShowInviteModal(false)}>Annuler</button>
                <button className="btn-primary" disabled={!inviteEmail}>
                  <Mail className="w-4 h-4" />
                  Envoyer l&apos;invitation
                </button>
              </div>
            </div>
          </Modal>
        </div>
      </div>
    </>
  );
}
