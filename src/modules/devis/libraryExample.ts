/**
 * Fichier d'exemple pour l'import d'une liste de prix dans la bibliothèque : un CSV que Excel ouvre tel quel
 * (séparateur point-virgule, décimales à la virgule, accents gardés). Les intitulés de colonnes sont ceux que
 * l'import reconnaît (importFile.ts) ; les lignes sont du contenu d'exemple, pas des libellés d'interface.
 */
const HEADER = ["Code", "Libellé", "Unité", "Prix unitaire HTVA", "Catégorie", "Descriptif"];
const ROWS: string[][] = [
  ["GO-001", "Démolition de cloison en blocs, évacuation comprise", "m²", "28,50", "Gros œuvre", "Démolition soignée, tri et évacuation des gravats vers un centre agréé."],
  ["GO-002", "Maçonnerie en blocs béton de 14 cm", "m²", "62,00", "Gros œuvre", "Blocs creux 39 x 14 x 19, mortier de pose, joints pleins."],
  ["PL-001", "Cloison en plaques de plâtre sur ossature métallique 100 mm", "m²", "48,75", "Plafonnage et cloisons", "Double parement, isolant en laine minérale 60 mm, joints finis prêts à peindre."],
  ["EL-001", "Point lumineux simple allumage", "pce", "95,00", "Électricité", "Câblage, boîtier, interrupteur et raccordement ; appareil d'éclairage non compris."],
  ["SA-001", "Raccordement d'un lavabo, alimentation et évacuation", "pce", "210,00", "Sanitaire", ""],
  ["PE-001", "Peinture acrylique deux couches sur murs préparés", "m²", "14,20", "Peinture", ""],
  ["DIV-001", "Nettoyage de fin de chantier", "ff", "450,00", "Divers", "Forfait pour une habitation unifamiliale."],
];

const cell = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export const libraryExampleCsv = () => `﻿${[HEADER, ...ROWS].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;

export function downloadLibraryExample() {
  const url = URL.createObjectURL(new Blob([libraryExampleCsv()], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "exemple-liste-de-prix.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
