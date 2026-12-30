/** Libellés lisibles des codes d'action du journal d'activité (`ActivityLogService.record`). */
export const ACTIVITY_ACTION_LABELS: Record<string, string> = {
  "admin.author.create": "Auteur créé",
  "admin.author.update": "Auteur modifié",
  "admin.author.delete": "Auteur supprimé",
  "admin.author.photo": "Photo d'auteur modifiée",
  "admin.category.create": "Catégorie créée",
  "admin.category.update": "Catégorie modifiée",
  "admin.category.delete": "Catégorie supprimée",
  "admin.work.create": "Œuvre créée",
  "admin.work.update": "Œuvre modifiée",
  "admin.work.delete": "Œuvre supprimée",
  "admin.work.feature": "Œuvre mise en avant",
  "admin.work.unfeature": "Mise en avant retirée",
  "admin.work.cover": "Couverture modifiée",
  "admin.work.format.create": "Format ajouté",
  "admin.work.format.update": "Format modifié",
  "admin.work.format.delete": "Format supprimé",
  "admin.work.format.file": "Fichier de format téléversé",
  "admin.commission-rule.create": "Règle de commission créée",
  "admin.commission-rule.update": "Règle de commission modifiée",
  "admin.commission-rule.delete": "Règle de commission supprimée",
  "order.create": "Commande passée",
  "order.cancel": "Commande annulée",
  "admin.order.status": "Statut de commande modifié",
  "admin.order.refund": "Commande remboursée",
  "payment.initialize": "Paiement initié",
  "auth.setup.superadmin_created": "Compte superadmin créé",
  "auth.register": "Inscription",
  "auth.login.success": "Connexion réussie",
  "auth.login.failed": "Tentative de connexion échouée",
  "auth.login.unverified": "Connexion refusée (e-mail non vérifié)",
  "auth.login.otp_sent": "Code de connexion envoyé",
  "auth.login.otp_failed": "Code de connexion incorrect",
  "auth.login.otp_resend": "Code de connexion renvoyé",
  "auth.email.verify": "E-mail vérifié",
  "auth.email.verify.resend": "E-mail de vérification renvoyé",
  "auth.profile.update": "Profil modifié",
  "auth.password.change": "Mot de passe modifié",
  "auth.logout": "Déconnexion",
  "admin.distribution-terms.publish": "Conditions de répartition publiées",
  "admin.team.invite": "Membre invité",
  "admin.team.update_role": "Rôle de membre modifié",
  "admin.team.remove": "Membre retiré",
  "admin.economic-settings.update": "Modèle économique modifié",
  "admin.preview-settings.update": "Réglages de l'aperçu modifiés",
  "admin.payout.approve": "Retrait approuvé",
  "admin.payout.reject": "Retrait refusé",
  "admin.payout.mark_paid": "Retrait marqué comme payé",
  "tenant.payout.request": "Retrait demandé",
  // Second facteur et mot de passe. Ces lignes sont les plus sensibles du
  // journal : sans libellé, elles s'affichaient en clé brute — « auth.2fa.enabled ».
  "auth.2fa.enabled": "Double authentification activée",
  "auth.2fa.disabled": "Double authentification désactivée",
  "auth.2fa.recovery_codes_regenerated": "Codes de récupération régénérés",
  "auth.2fa.admin_reset": "Double authentification réinitialisée en ligne de commande",
  "auth.login.totp_required": "Second facteur demandé",
  "auth.login.totp_success": "Second facteur validé",
  "auth.login.totp_failed": "Second facteur incorrect",
  "auth.login.totp_expired": "Second facteur expiré",
  "auth.login.recovery_success": "Connexion par code de récupération",
  "auth.login.recovery_failed": "Code de récupération incorrect",
  "auth.password.reset_request": "Réinitialisation de mot de passe demandée",
  "auth.password.reset": "Mot de passe réinitialisé",
};

export function activityActionLabel(action: string): string {
  return ACTIVITY_ACTION_LABELS[action] ?? action;
}

/** Libellés des types d'entité (`entity_type`), pour compléter le libellé d'action à l'affichage. */
export const ACTIVITY_ENTITY_LABELS: Record<string, string> = {
  author: "auteur",
  category: "catégorie",
  work: "œuvre",
  work_format: "format",
  commission_rule: "règle de commission",
  order: "commande",
  payment: "paiement",
  user: "utilisateur",
  tenant_member: "membre",
  distribution_terms: "conditions de répartition",
  payout: "demande de retrait",
  setting: "réglage",
};

export function activityEntityLabel(entityType: string | null): string | null {
  if (!entityType) return null;
  return ACTIVITY_ENTITY_LABELS[entityType] ?? entityType;
}
