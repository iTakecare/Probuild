// Essais de la lecture des registres d'entreprises. Aucune dépendance : node --test src/lib/companyLookup.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { companyOf, decodeEntities, legalFormShort, parseKboText, parseVies } from "./companyLookup.ts";

// Texte tel que la base le rend pour un service public fédéral (fiche publique de la BCE).
const BOSA =
  "Statut:|Actif|Situation juridique: |Situation normale|Depuis le 1 mars 2017|Date de début:|1 mars 2017|Dénomination:|Service Public F&eacute;d&eacute;ral Strat&eacute;gie et Appui|Dénomination en français, depuis le 1 mars 2017|Federale Overheidsdienst Beleid en Ondersteuning|Dénomination en néerlandais, depuis le 1 mars 2017|Abréviation:|SPF BOSA|Dénomination en français, depuis le 1 mars 2017|Adresse du siège:|Boulevard Simon Bolivar&nbsp;30 &nbsp; Boîte&nbsp;1 |1000&nbsp;Bruxelles |Info supplémentaires: |Bolivar 30 |Depuis le 23 juillet 2026|Numéro de téléphone: |+3227407474 |Depuis le 1 mars 2017|(1)|Numéro de fax: |Pas de données reprises dans la BCE.|E-mail: |info@bosa.fgov.be |Depuis le 1 janvier 2024|Adresse web: |www.bosa.be |Depuis le 1 mars 2017|(1)|Type d'entité: |Personne morale|Forme légale: |Service public fédéral |Depuis le 1 mars 2017|Nombre d'unités d'établissement (UE): |4|&nbsp; |";

test("entités HTML, majuscules comprises", () => {
  assert.equal(decodeEntities("F&eacute;d&eacute;ral &amp; F&Ouml;D &#233; &#xE9; &inconnu;"), "Fédéral & FÖD é é &inconnu;");
});

test("fiche BCE : dénomination en français, adresse, contact, statut", () => {
  const c = parseKboText(BOSA);
  assert.deepEqual(c, {
    name: "Service Public Fédéral Stratégie et Appui",
    legalForm: "Service public fédéral",
    active: true,
    address: "Boulevard Simon Bolivar 30 Boîte 1",
    postal_code: "1000",
    city: "Bruxelles",
    phone: "+3227407474",
    email: "info@bosa.fgov.be",
    website: "www.bosa.be",
  });
});

test("fiche BCE : société, forme légale abrégée ajoutée au nom, rien d'inventé quand la BCE n'a pas la donnée", () => {
  const c = parseKboText(
    "Statut:|Actif|Dénomination:|EXEMPLE CONSTRUCT|Dénomination en français, depuis le 2 mai 2022|Adresse du siège:|Rue de l'Essai 12 |6000 Charleroi |Depuis le 2 mai 2022|Numéro de téléphone: |Pas de données reprises dans la BCE.|Numéro de fax: |Pas de données reprises dans la BCE.|E-mail: |Pas de données reprises dans la BCE.|Adresse web: |Pas de données reprises dans la BCE.|Type d'entité: |Personne morale|Forme légale: |Société à responsabilité limitée |Depuis le 2 mai 2022|",
  );
  assert.equal(c.name, "EXEMPLE CONSTRUCT SRL");
  assert.equal(c.address, "Rue de l'Essai 12");
  assert.deepEqual([c.postal_code, c.city, c.phone, c.email, c.website], ["6000", "Charleroi", "", "", ""]);
  assert.equal(parseKboText("Statut:|Actif|Dénomination:|Menuiserie Exemple SRL|Forme légale: |Société à responsabilité limitée |").name, "Menuiserie Exemple SRL");
});

test("fiche BCE : entreprise arrêtée, personne physique, texte vide", () => {
  assert.equal(parseKboText("Statut:|Arrêté|Dénomination:|ANCIENNE SA|").active, false);
  assert.equal(parseKboText("Statut:|Actif|Nom:|Dupont , Jean|Adresse du siège:|Pas de données reprises dans la BCE.|Numéro de téléphone: |").address, "");
  assert.equal(parseKboText(""), null);
  assert.equal(parseKboText("Statut:|Actif|Adresse du siège:|Rue X 1|1000 Bruxelles|"), null);
});

test("formes légales", () => {
  assert.equal(legalFormShort("Société anonyme"), "SA");
  assert.equal(legalFormShort("Association sans but lucratif "), "ASBL");
  assert.equal(legalFormShort("Service public fédéral"), "");
});

test("VIES : dernière ligne = code postal et localité", () => {
  assert.deepEqual(parseVies("SRL Exemple", "Rue de l'Essai 12\n6000 Charleroi"), {
    name: "SRL Exemple", legalForm: "", active: true, address: "Rue de l'Essai 12", postal_code: "6000", city: "Charleroi", phone: "", email: "", website: "",
  });
  const fr = parseVies("SAS EXEMPLE", "12 RUE DE L ESSAI\n75008 PARIS");
  assert.deepEqual([fr.address, fr.postal_code, fr.city], ["12 RUE DE L ESSAI", "75008", "PARIS"]);
  const nl = parseVies("Voorbeeld B.V.", "Proefstraat 00012\n1234AB AMSTERDAM");
  assert.deepEqual([nl.postal_code, nl.city], ["1234AB", "AMSTERDAM"]);
  // Une seule ligne : on ne devine pas le découpage.
  assert.deepEqual([parseVies("X GmbH", "Musterstr. 1").address, parseVies("X GmbH", "Musterstr. 1").city], ["Musterstr. 1", ""]);
  assert.equal(parseVies(null, null), null);
});

test("réponse de la base → entreprise", () => {
  assert.equal(companyOf({ status: "found", source: "kbo", vat: "BE0671516647", text: BOSA }).city, "Bruxelles");
  assert.equal(companyOf({ status: "found", source: "vies", vat: "FR12345678901", name: "SAS EXEMPLE", address: "1 RUE A\n75001 PARIS" }).city, "PARIS");
  assert.equal(companyOf({ status: "not_found", vat: "BE0199999944" }), null);
  assert.equal(companyOf(null), null);
});
