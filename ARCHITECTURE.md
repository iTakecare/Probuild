# ProBuild - Architecture Globale (Ecosysteme Connecte)

ProBuild fonctionne comme une chaine continue de modules connectes. Chaque module:

- Lit les donnees des autres modules
- Met a jour automatiquement les indicateurs (KPI, retards, marge, risques)
- Alimente les modules suivants
- Evite la double saisie (une information est saisie une fois, puis reutilisee)

## Vue d'ensemble (flux logique)

1. Dashboard global
2. Gestion des chantiers
3. Metre IA
4. Structure des lots
5. Consultation sous-traitants
6. Analyse automatique des devis (offres sous-traitants)
7. Simulation marge & rentabilite
8. Planning chantier
9. Portail sous-traitant
10. Portail architecte
11. Portail client
12. Reception
13. DIU automatique
14. Facturation & Peppol

## 1. Dashboard Global

**Role**
Centre de pilotage strategique.

**Utilisation**

- Voir les KPI
- Voir les retards
- Voir la marge globale
- Acceder rapidement aux projets

**Connexions**

- Lit les donnees financieres (factures/paiements)
- Lit le planning (evenements/taches)
- Lit les validations architecte
- Lit les alertes sous-traitants

**Ce que ca fait**

- Recalcule la marge globale en temps reel
- Affiche les projets a risque
- Centralise les actions urgentes

## 2. Gestion des Chantiers

**Role**
Creer et structurer un projet.

**Utilisation**

- Creer un chantier
- Modifier budget
- Assigner intervenants
- Cloturer

**Connexions**

- Declenche la structure des lots
- Initialise le module Metre IA
- Active le module Planning
- Prepare les sous-traitants

**Ce que ca fait**

- Genere une architecture complete (lots, base projet)
- Cree une base financiere initiale
- Active les modules lies

## 3. Metre IA

**Role**
Analyser les plans et calculer les quantites.

**Utilisation**

- Import plan
- Valider echelle
- Generer surfaces
- Export quantites

**Connexions**

- Alimente les lots automatiquement
- Alimente le module Sous-traitant
- Pre-remplit les estimations financieres

**Ce que ca fait**

- Calcule m2, m3, ml
- Arrondit automatiquement au superieur
- Genere une vue 3D (si disponible)
- Detecte incoherences

## 4. Structure des Lots

**Role**
Organiser les corps de metier.

**Utilisation**

- Ajouter lot
- Modifier lot
- Ajouter taches

**Connexions**

- Relie au Metre IA
- Relie au Planning
- Relie aux Sous-traitants
- Relie au module Marge

**Ce que ca fait**

- Structure le chantier par corps de metier
- Permet une consultation ciblee
- Sert de base budgetaire

## 5. Consultation Sous-traitants

**Role**
Envoyer les dossiers aux entreprises.

**Utilisation**

- Selectionner lot
- Ajouter documents
- Envoyer lien securise

**Connexions**

- Lit les plans
- Lit les fiches techniques
- Lit le cahier des charges
- Envoie vers portail sous-traitant

**Ce que ca fait**

- Genere un dossier complet
- Cree un lien securise
- Trace les reponses

## 6. Analyse Automatique des Devis

**Role**
Comparer intelligemment les offres.

**Utilisation**

- Import PDF
- Comparatif automatique
- Selection gagnant

**Connexions**

- Met a jour la marge
- Met a jour le budget chantier
- Active planning lot

**Ce que ca fait**

- Reconnait le corps de metier
- Classe automatiquement
- Calcule l'impact financier

## 7. Simulation Marge & Rentabilite

**Role**
Piloter la rentabilite.

**Utilisation**

- Modifier % marge
- Simuler scenarios
- Voir marge brute globale

**Connexions**

- Relie aux devis (offres)
- Relie au budget client
- Relie aux avenants

**Ce que ca fait**

- Calcule marge par lot
- Calcule marge globale
- Simule impact avenant

## 8. Planning Chantier

**Role**
Organiser le temps.

**Utilisation**

- Voir Gantt
- Modifier dates
- Voir dependances

**Connexions**

- Relie aux lots
- Relie aux sous-traitants
- Relie aux retards dashboard

**Ce que ca fait**

- Ajuste planning automatiquement
- Declenche alertes retard

## 9. Portail Sous-traitant

**Role**
Interface externe limitee.

**Utilisation**

- Voir son lot
- Upload documents
- Valider tranche

**Connexions**

- Met a jour planning
- Met a jour finances
- Met a jour etat d'avancement

**Ce que ca fait**

- Securise l'acces
- Trace interventions

## 10. Portail Architecte

**Role**
Validation independante.

**Utilisation**

- Valider etat
- Voir avenants
- Approuver factures

**Connexions**

- Debloque facturation
- Met a jour budget client

**Ce que ca fait**

- Securise paiement
- Trace validation

## 11. Portail Client

**Role**
Transparence totale.

**Utilisation**

- Voir budget
- Voir avenants
- Voir decompte
- Poser questions

**Connexions**

- Relie finances
- Relie planning
- Relie avenants

**Ce que ca fait**

- Affiche solde restant
- Affiche echeances

## 12. Reception

**Role**
Cloturer proprement.

**Utilisation**

- Generer PV
- Ajouter reserves
- Signature electronique

**Connexions**

- Met a jour statut chantier
- Prepare DIU

## 13. DIU Automatique

**Role**
Compilation finale.

**Utilisation**

- Generer dossier complet
- Export PDF

**Connexions**

- Recupere plans
- Recupere fiches techniques
- Recupere attestations

## 14. Facturation & Peppol

**Role**
Conformite legale Belgique.

**Utilisation**

- Generer facture
- Envoyer via Peppol

**Connexions**

- Relie validation architecte
- Relie budget client
- Relie marge

**Ce que ca fait**

- Automatise facturation
- Garantit conformite legale

